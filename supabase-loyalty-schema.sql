-- ==============================================================================
-- MKART STORE: DIGITAL LOYALTY PROGRAM SCHEMA, RLS POLICIES & RPC FUNCTIONS
-- Run this in Supabase Project Dashboard -> SQL Editor -> Click 'Run'
-- Safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS)
-- ==============================================================================

-- 1. Loyalty Settings (Dynamic Monthly Free Gift & Social Links)
CREATE TABLE IF NOT EXISTS public.loyalty_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    current_gift_title TEXT NOT NULL DEFAULT 'Tempered Glass',
    current_gift_subtitle TEXT NOT NULL DEFAULT 'Free Store Gift on completing every 3 visits',
    instagram_url TEXT NOT NULL DEFAULT 'https://instagram.com/mkartvizag',
    whatsapp_group_url TEXT NOT NULL DEFAULT 'https://chat.whatsapp.com/',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.loyalty_settings (id, current_gift_title, current_gift_subtitle, instagram_url, whatsapp_group_url)
VALUES (
    'default',
    'Tempered Glass',
    'Free Store Gift on completing every 3 visits',
    'https://instagram.com/mkartvizag',
    'https://chat.whatsapp.com/'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.loyalty_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Allow public read loyalty_settings"
ON public.loyalty_settings
FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Admin write loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Admin write loyalty_settings"
ON public.loyalty_settings
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- 2. Loyalty Customers (Phone-keyed profiles + MPIN set after 1st 3-stamp reward)
CREATE TABLE IF NOT EXISTS public.loyalty_customers (
    phone TEXT PRIMARY KEY CHECK (phone ~ '^[0-9]{10}$'),
    name TEXT NOT NULL,
    total_stamps INTEGER NOT NULL DEFAULT 0 CHECK (total_stamps >= 0),
    mpin TEXT CHECK (mpin IS NULL OR mpin ~ '^[0-9]{4}$'),
    mpin_set_at TIMESTAMP WITH TIME ZONE,
    total_bill_amount NUMERIC NOT NULL DEFAULT 0 CHECK (total_bill_amount >= 0),
    last_approved_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.loyalty_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access loyalty_customers" ON public.loyalty_customers;
CREATE POLICY "Admin full access loyalty_customers"
ON public.loyalty_customers
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- 3. Loyalty Visits (Counter QR check-ins -> Admin approval -> 1 visit/day rule)
CREATE TABLE IF NOT EXISTS public.loyalty_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone TEXT NOT NULL REFERENCES public.loyalty_customers(phone) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    bill_amount NUMERIC NOT NULL CHECK (bill_amount > 0),
    visit_date DATE NOT NULL DEFAULT ((timezone('Asia/Kolkata', now()))::date),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    stamp_number INTEGER,
    level_number INTEGER,
    admin_note TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS loyalty_visits_one_per_day_idx
ON public.loyalty_visits (phone, visit_date)
WHERE status IN ('pending', 'approved');

CREATE INDEX IF NOT EXISTS loyalty_visits_status_created_idx
ON public.loyalty_visits (status, created_at DESC);

ALTER TABLE public.loyalty_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access loyalty_visits" ON public.loyalty_visits;
CREATE POLICY "Admin full access loyalty_visits"
ON public.loyalty_visits
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- 4. Loyalty Rewards (Generated on every 3rd stamp: 3, 6, 9..., 3-month validity)
CREATE TABLE IF NOT EXISTS public.loyalty_rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone TEXT NOT NULL REFERENCES public.loyalty_customers(phone) ON DELETE CASCADE,
    level_number INTEGER NOT NULL CHECK (level_number >= 1),
    claim_code TEXT NOT NULL UNIQUE CHECK (claim_code ~ '^[0-9]{6}$'),
    status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (status IN ('unclaimed', 'claimed')),
    earned_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT (timezone('utc'::text, now()) + interval '3 months') NOT NULL,
    scratched_at TIMESTAMP WITH TIME ZONE,
    claimed_at TIMESTAMP WITH TIME ZONE,
    claimed_gift_title TEXT
);

ALTER TABLE public.loyalty_rewards ADD COLUMN IF NOT EXISTS scratched_at TIMESTAMP WITH TIME ZONE;

CREATE UNIQUE INDEX IF NOT EXISTS loyalty_rewards_phone_level_idx
ON public.loyalty_rewards (phone, level_number);

CREATE INDEX IF NOT EXISTS loyalty_rewards_code_idx
ON public.loyalty_rewards (claim_code);

ALTER TABLE public.loyalty_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access loyalty_rewards" ON public.loyalty_rewards;
CREATE POLICY "Admin full access loyalty_rewards"
ON public.loyalty_rewards
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- Enable Realtime on loyalty_visits for live Admin badge updates
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.loyalty_visits;
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
    END IF;
END $$;

-- Helper: Normalize Indian 10-digit phone number
CREATE OR REPLACE FUNCTION public.loyalty_normalize_phone(p_raw TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT right(regexp_replace(COALESCE(p_raw, ''), '\D', '', 'g'), 10);
$$;

-- ==============================================================================
-- CUSTOMER RPCs (SECURITY DEFINER — Never expose other customers' data or MPINs)
-- ==============================================================================

-- A. Get full safe loyalty account view for a phone number (codes stay masked behind MPIN)
CREATE OR REPLACE FUNCTION public.loyalty_get_account(p_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_today DATE := (timezone('Asia/Kolkata', now()))::date;
    v_cust public.loyalty_customers%ROWTYPE;
    v_settings public.loyalty_settings%ROWTYPE;
    v_today_visit public.loyalty_visits%ROWTYPE;
    v_has_today BOOLEAN := false;
    v_unclaimed JSONB := '[]'::jsonb;
    v_claimed JSONB := '[]'::jsonb;
    v_expired JSONB := '[]'::jsonb;
    v_recent_visits JSONB := '[]'::jsonb;
    v_stamps INTEGER := 0;
    v_level INTEGER := 1;
    v_level_progress INTEGER := 0;
    v_unclaimed_count INTEGER := 0;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'Please enter a valid 10-digit mobile number.';
    END IF;

    SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 'default' LIMIT 1;
    IF NOT FOUND THEN
        v_settings.current_gift_title := 'Tempered Glass';
        v_settings.current_gift_subtitle := 'Free Store Gift on completing every 3 visits';
        v_settings.instagram_url := 'https://instagram.com/mkartvizag';
        v_settings.whatsapp_group_url := 'https://chat.whatsapp.com/';
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_phone LIMIT 1;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'exists', false,
            'phone', v_phone,
            'name', '',
            'total_stamps', 0,
            'current_level', 1,
            'level_progress', 0,
            'stamps_to_next', 3,
            'has_mpin', false,
            'needs_mpin_setup', false,
            'today_visit', NULL,
            'unclaimed_rewards', '[]'::jsonb,
            'claimed_rewards', '[]'::jsonb,
            'expired_rewards', '[]'::jsonb,
            'recent_visits', '[]'::jsonb,
            'settings', jsonb_build_object(
                'current_gift_title', 'Surprise Free Gift',
                'current_gift_subtitle', 'Complete 3 store visits to unlock & scratch your mystery gift',
                'instagram_url', v_settings.instagram_url,
                'whatsapp_group_url', v_settings.whatsapp_group_url
            )
        );
    END IF;

    v_stamps := GREATEST(0, COALESCE(v_cust.total_stamps, 0));
    v_level := (v_stamps / 3) + 1;
    v_level_progress := v_stamps % 3;

    SELECT * INTO v_today_visit
    FROM public.loyalty_visits
    WHERE phone = v_phone AND visit_date = v_today AND status IN ('pending', 'approved')
    ORDER BY created_at DESC
    LIMIT 1;
    v_has_today := FOUND;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', r.id,
            'level_number', r.level_number,
            'is_scratched', (r.scratched_at IS NOT NULL),
            'gift_title', CASE WHEN r.scratched_at IS NOT NULL THEN v_settings.current_gift_title ELSE 'Mystery Free Gift' END,
            'gift_subtitle', CASE WHEN r.scratched_at IS NOT NULL THEN v_settings.current_gift_subtitle ELSE 'Tap Claim & Scratch to reveal your reward!' END,
            'earned_at', r.earned_at,
            'expires_at', r.expires_at,
            'scratched_at', r.scratched_at,
            'days_left', GREATEST(0, CEIL(EXTRACT(EPOCH FROM (r.expires_at - now())) / 86400.0)::INTEGER),
            'mpin_required', true
        ) ORDER BY r.level_number DESC
    ), '[]'::jsonb)
    INTO v_unclaimed
    FROM public.loyalty_rewards r
    WHERE r.phone = v_phone AND r.status = 'unclaimed' AND r.expires_at > now();

    v_unclaimed_count := jsonb_array_length(v_unclaimed);

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', r.id,
            'level_number', r.level_number,
            'gift_title', COALESCE(NULLIF(trim(r.claimed_gift_title), ''), v_settings.current_gift_title),
            'earned_at', r.earned_at,
            'claimed_at', r.claimed_at,
            'claim_code', r.claim_code
        ) ORDER BY r.claimed_at DESC NULLS LAST, r.level_number DESC
    ), '[]'::jsonb)
    INTO v_claimed
    FROM public.loyalty_rewards r
    WHERE r.phone = v_phone AND r.status = 'claimed';

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', r.id,
            'level_number', r.level_number,
            'gift_title', CASE WHEN r.scratched_at IS NOT NULL THEN v_settings.current_gift_title ELSE 'Mystery Free Gift' END,
            'earned_at', r.earned_at,
            'expires_at', r.expires_at
        ) ORDER BY r.expires_at DESC
    ), '[]'::jsonb)
    INTO v_expired
    FROM public.loyalty_rewards r
    WHERE r.phone = v_phone AND r.status = 'unclaimed' AND r.expires_at <= now();

    -- Visit history is loaded lazily via loyalty_get_visits() to keep account load fast
    v_recent_visits := '[]'::jsonb;

    RETURN jsonb_build_object(
        'exists', true,
        'phone', v_cust.phone,
        'name', v_cust.name,
        'total_stamps', v_stamps,
        'current_level', v_level,
        'level_progress', v_level_progress,
        'stamps_to_next', 3 - v_level_progress,
        'has_mpin', (v_cust.mpin IS NOT NULL),
        'needs_mpin_setup', (v_cust.mpin IS NULL AND (v_stamps >= 3 OR v_unclaimed_count > 0)),
        'today_visit', CASE WHEN v_has_today THEN jsonb_build_object(
            'id', v_today_visit.id,
            'status', v_today_visit.status,
            'bill_amount', v_today_visit.bill_amount,
            'visit_date', v_today_visit.visit_date,
            'created_at', v_today_visit.created_at
        ) ELSE NULL END,
        'unclaimed_rewards', v_unclaimed,
        'claimed_rewards', v_claimed,
        'expired_rewards', v_expired,
        'recent_visits', v_recent_visits,
        'settings', jsonb_build_object(
            'current_gift_title', 'Surprise Free Gift',
            'current_gift_subtitle', 'Complete 3 store visits to unlock & scratch your mystery gift',
            'instagram_url', v_settings.instagram_url,
            'whatsapp_group_url', v_settings.whatsapp_group_url
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_get_account(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_get_account(TEXT) TO anon, authenticated;

-- A2. Lazy-load Visit History only when customer clicks "View Visit History"
CREATE OR REPLACE FUNCTION public.loyalty_get_visits(p_phone TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_visits JSONB := '[]'::jsonb;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'Invalid mobile number.';
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', v.id,
            'bill_amount', v.bill_amount,
            'visit_date', v.visit_date,
            'status', v.status,
            'stamp_number', v.stamp_number,
            'level_number', v.level_number,
            'created_at', v.created_at
        ) ORDER BY v.created_at DESC
    ), '[]'::jsonb)
    INTO v_visits
    FROM (
        SELECT * FROM public.loyalty_visits
        WHERE phone = v_phone
        ORDER BY created_at DESC
        LIMIT 20
    ) v;

    RETURN jsonb_build_object('ok', true, 'visits', v_visits);
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_get_visits(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_get_visits(TEXT) TO anon, authenticated;

-- B. Submit in-store Counter QR visit (creates customer if new, enforces 1 visit/day, goes to Admin pending queue)
CREATE OR REPLACE FUNCTION public.loyalty_submit_visit(p_phone TEXT, p_name TEXT, p_bill_amount NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_name TEXT := trim(COALESCE(p_name, ''));
    v_bill NUMERIC := ROUND(COALESCE(p_bill_amount, 0), 2);
    v_today DATE := (timezone('Asia/Kolkata', now()))::date;
    v_cust public.loyalty_customers%ROWTYPE;
    v_existing public.loyalty_visits%ROWTYPE;
    v_visit_id UUID;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'Please enter a valid 10-digit WhatsApp mobile number.';
    END IF;
    IF v_bill <= 0 OR v_bill > 1000000 THEN
        RAISE EXCEPTION 'Please enter a valid bill amount.';
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_phone FOR UPDATE;
    IF NOT FOUND THEN
        IF length(v_name) < 2 THEN
            RAISE EXCEPTION 'Please enter your name to join MKart Loyalty.';
        END IF;
        INSERT INTO public.loyalty_customers (phone, name)
        VALUES (v_phone, v_name)
        RETURNING * INTO v_cust;
    ELSE
        v_name := v_cust.name;
    END IF;

    SELECT * INTO v_existing
    FROM public.loyalty_visits
    WHERE phone = v_phone AND visit_date = v_today AND status IN ('pending', 'approved')
    LIMIT 1;

    IF FOUND THEN
        IF v_existing.status = 'approved' THEN
            RETURN jsonb_build_object(
                'ok', false,
                'reason', 'already_stamped_today',
                'message', 'You already earned today''s visit stamp! One purchase per day counts — come back tomorrow for your next stamp.',
                'account', public.loyalty_get_account(v_phone)
            );
        ELSE
            RETURN jsonb_build_object(
                'ok', false,
                'reason', 'already_pending_today',
                'message', 'Today''s bill (₹' || ROUND(v_existing.bill_amount)::TEXT || ') is already sent for store confirmation!',
                'account', public.loyalty_get_account(v_phone)
            );
        END IF;
    END IF;

    INSERT INTO public.loyalty_visits (phone, customer_name, bill_amount, visit_date, status)
    VALUES (v_phone, v_name, v_bill, v_today, 'pending')
    RETURNING id INTO v_visit_id;

    RETURN jsonb_build_object(
        'ok', true,
        'visit_id', v_visit_id,
        'message', 'Submitted! Please ask the counter staff to confirm your bill.',
        'account', public.loyalty_get_account(v_phone)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_submit_visit(TEXT, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_submit_visit(TEXT, TEXT, NUMERIC) TO anon, authenticated;

-- C. Set 4-digit MPIN (Allowed only after unlocking 1st 3-stamp reward and when MPIN is currently NULL)
CREATE OR REPLACE FUNCTION public.loyalty_set_mpin(p_phone TEXT, p_mpin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_mpin TEXT := trim(COALESCE(p_mpin, ''));
    v_cust public.loyalty_customers%ROWTYPE;
    v_has_reward BOOLEAN := false;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'Invalid mobile number.';
    END IF;
    IF v_mpin !~ '^[0-9]{4}$' THEN
        RAISE EXCEPTION 'MPIN must be exactly 4 digits.';
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_phone FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Loyalty account not found.';
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.loyalty_rewards WHERE phone = v_phone) INTO v_has_reward;
    IF v_cust.total_stamps < 3 AND NOT v_has_reward THEN
        RAISE EXCEPTION 'Complete 3 stamps first to unlock your Free Gift and set an MPIN.';
    END IF;

    IF v_cust.mpin IS NOT NULL THEN
        RAISE EXCEPTION 'MPIN is already set. If you forgot your MPIN, please ask MKart store admin to reset it.';
    END IF;

    UPDATE public.loyalty_customers
    SET mpin = v_mpin, mpin_set_at = timezone('utc', now()), updated_at = timezone('utc', now())
    WHERE phone = v_phone;

    RETURN jsonb_build_object(
        'ok', true,
        'account', public.loyalty_get_account(v_phone)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_set_mpin(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_set_mpin(TEXT, TEXT) TO anon, authenticated;

-- D. Verify MPIN & Reveal Unclaimed Reward 6-Digit Codes + QR Payload
CREATE OR REPLACE FUNCTION public.loyalty_reveal_rewards(p_phone TEXT, p_mpin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_mpin TEXT := trim(COALESCE(p_mpin, ''));
    v_cust public.loyalty_customers%ROWTYPE;
    v_settings public.loyalty_settings%ROWTYPE;
    v_rewards JSONB := '[]'::jsonb;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' OR v_mpin !~ '^[0-9]{4}$' THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Enter your 4-digit MPIN.');
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_phone LIMIT 1;
    IF NOT FOUND OR v_cust.mpin IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'message', 'MPIN not set yet.');
    END IF;

    IF v_cust.mpin <> v_mpin THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Incorrect MPIN. Ask store staff if you forgot it.');
    END IF;

    SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 'default' LIMIT 1;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', r.id,
            'level_number', r.level_number,
            'is_scratched', (r.scratched_at IS NOT NULL),
            'claim_code', CASE WHEN r.scratched_at IS NOT NULL THEN r.claim_code ELSE NULL END,
            'qr_payload', CASE WHEN r.scratched_at IS NOT NULL THEN ('MKART-LOYALTY:' || r.claim_code) ELSE NULL END,
            'gift_title', CASE WHEN r.scratched_at IS NOT NULL THEN COALESCE(v_settings.current_gift_title, 'Tempered Glass') ELSE 'Mystery Free Gift' END,
            'earned_at', r.earned_at,
            'expires_at', r.expires_at,
            'scratched_at', r.scratched_at
        ) ORDER BY r.level_number DESC
    ), '[]'::jsonb)
    INTO v_rewards
    FROM public.loyalty_rewards r
    WHERE r.phone = v_phone AND r.status = 'unclaimed' AND r.expires_at > now();

    RETURN jsonb_build_object(
        'ok', true,
        'rewards', v_rewards
    );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_reveal_rewards(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_reveal_rewards(TEXT, TEXT) TO anon, authenticated;

-- D2. Scratch & Reveal Unclaimed Reward (verifies MPIN, sets scratched_at, returns live gift + 6-digit code & QR)
CREATE OR REPLACE FUNCTION public.loyalty_mark_scratched(p_phone TEXT, p_reward_id UUID, p_mpin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_mpin TEXT := trim(COALESCE(p_mpin, ''));
    v_cust public.loyalty_customers%ROWTYPE;
    v_reward public.loyalty_rewards%ROWTYPE;
    v_settings public.loyalty_settings%ROWTYPE;
BEGIN
    IF v_phone !~ '^[0-9]{10}$' OR v_mpin !~ '^[0-9]{4}$' THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Enter your 4-digit MPIN.');
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_phone LIMIT 1;
    IF NOT FOUND OR v_cust.mpin IS NULL OR v_cust.mpin <> v_mpin THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Incorrect MPIN.');
    END IF;

    SELECT * INTO v_reward
    FROM public.loyalty_rewards
    WHERE id = p_reward_id AND phone = v_phone
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'message', 'Reward not found.');
    END IF;
    IF v_reward.status = 'claimed' THEN
        RETURN jsonb_build_object('ok', false, 'message', 'This reward has already been claimed.');
    END IF;
    IF v_reward.expires_at <= now() THEN
        RETURN jsonb_build_object('ok', false, 'message', 'This reward has expired.');
    END IF;

    IF v_reward.scratched_at IS NULL THEN
        UPDATE public.loyalty_rewards
        SET scratched_at = timezone('utc', now())
        WHERE id = v_reward.id
        RETURNING * INTO v_reward;
    END IF;

    SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 'default' LIMIT 1;

    RETURN jsonb_build_object(
        'ok', true,
        'reward', jsonb_build_object(
            'id', v_reward.id,
            'level_number', v_reward.level_number,
            'is_scratched', true,
            'claim_code', v_reward.claim_code,
            'qr_payload', 'MKART-LOYALTY:' || v_reward.claim_code,
            'gift_title', COALESCE(v_settings.current_gift_title, 'Tempered Glass'),
            'earned_at', v_reward.earned_at,
            'expires_at', v_reward.expires_at,
            'scratched_at', v_reward.scratched_at
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_mark_scratched(TEXT, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_mark_scratched(TEXT, UUID, TEXT) TO anon, authenticated;

-- ==============================================================================
-- ADMIN RPCs (Strictly restricted to authenticated public.is_mkart_admin())
-- ==============================================================================

-- E. Admin: Approve Pending Visit (+1 Stamp, generate 6-digit reward on every 3rd stamp)
CREATE OR REPLACE FUNCTION public.admin_loyalty_approve_visit(p_visit_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_visit public.loyalty_visits%ROWTYPE;
    v_cust public.loyalty_customers%ROWTYPE;
    v_new_stamps INTEGER;
    v_level INTEGER;
    v_code TEXT;
    v_reward public.loyalty_rewards%ROWTYPE;
    v_unlocked BOOLEAN := false;
    v_tries INTEGER := 0;
BEGIN
    IF NOT public.is_mkart_admin() THEN
        RAISE EXCEPTION 'Unauthorized: MKart Admin sign-in required.';
    END IF;

    SELECT * INTO v_visit FROM public.loyalty_visits WHERE id = p_visit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Visit request not found.';
    END IF;
    IF v_visit.status <> 'pending' THEN
        RAISE EXCEPTION 'This visit was already %.', v_visit.status;
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_visit.phone FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Customer record not found.';
    END IF;

    v_new_stamps := COALESCE(v_cust.total_stamps, 0) + 1;
    v_level := ((v_new_stamps - 1) / 3) + 1;

    UPDATE public.loyalty_customers
    SET total_stamps = v_new_stamps,
        total_bill_amount = COALESCE(total_bill_amount, 0) + COALESCE(v_visit.bill_amount, 0),
        last_approved_date = GREATEST(COALESCE(last_approved_date, v_visit.visit_date), v_visit.visit_date),
        updated_at = timezone('utc', now())
    WHERE phone = v_visit.phone;

    UPDATE public.loyalty_visits
    SET status = 'approved',
        stamp_number = v_new_stamps,
        level_number = v_level,
        reviewed_at = timezone('utc', now())
    WHERE id = p_visit_id;

    IF (v_new_stamps % 3) = 0 THEN
        v_unlocked := true;
        LOOP
            v_tries := v_tries + 1;
            v_code := lpad((floor(random() * 900000) + 100000)::INTEGER::TEXT, 6, '0');
            EXIT WHEN NOT EXISTS (SELECT 1 FROM public.loyalty_rewards WHERE claim_code = v_code);
            IF v_tries > 30 THEN
                RAISE EXCEPTION 'Could not allocate unique reward code, please retry.';
            END IF;
        END LOOP;

        INSERT INTO public.loyalty_rewards (phone, level_number, claim_code, status, earned_at, expires_at)
        VALUES (
            v_visit.phone,
            v_level,
            v_code,
            'unclaimed',
            timezone('utc', now()),
            timezone('utc', now()) + interval '3 months'
        )
        ON CONFLICT (phone, level_number) DO NOTHING
        RETURNING * INTO v_reward;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'phone', v_visit.phone,
        'customer_name', v_visit.customer_name,
        'stamp_number', v_new_stamps,
        'level_number', v_level,
        'unlocked_reward', v_unlocked,
        'claim_code', CASE WHEN v_unlocked THEN v_reward.claim_code ELSE NULL END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_loyalty_approve_visit(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_approve_visit(UUID) TO authenticated;

-- F. Admin: Reject Pending Visit
CREATE OR REPLACE FUNCTION public.admin_loyalty_reject_visit(p_visit_id UUID, p_note TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_visit public.loyalty_visits%ROWTYPE;
BEGIN
    IF NOT public.is_mkart_admin() THEN
        RAISE EXCEPTION 'Unauthorized: MKart Admin sign-in required.';
    END IF;

    SELECT * INTO v_visit FROM public.loyalty_visits WHERE id = p_visit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Visit request not found.';
    END IF;
    IF v_visit.status <> 'pending' THEN
        RAISE EXCEPTION 'This visit was already %.', v_visit.status;
    END IF;

    UPDATE public.loyalty_visits
    SET status = 'rejected',
        admin_note = COALESCE(p_note, ''),
        reviewed_at = timezone('utc', now())
    WHERE id = p_visit_id;

    RETURN jsonb_build_object('ok', true, 'id', p_visit_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_loyalty_reject_visit(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_reject_visit(UUID, TEXT) TO authenticated;

-- G. Admin: Check Coupon Validity (accepts 6 digits or 'MKART-LOYALTY:123456')
CREATE OR REPLACE FUNCTION public.admin_loyalty_check_coupon(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_digits TEXT := right(regexp_replace(COALESCE(p_code, ''), '\D', '', 'g'), 6);
    v_reward public.loyalty_rewards%ROWTYPE;
    v_cust public.loyalty_customers%ROWTYPE;
    v_settings public.loyalty_settings%ROWTYPE;
    v_validity TEXT;
BEGIN
    IF NOT public.is_mkart_admin() THEN
        RAISE EXCEPTION 'Unauthorized: MKart Admin sign-in required.';
    END IF;

    IF v_digits !~ '^[0-9]{6}$' THEN
        RETURN jsonb_build_object('found', false, 'validity', 'invalid', 'message', 'Enter a valid 6-digit gift code or scan the customer QR.');
    END IF;

    SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 'default' LIMIT 1;
    SELECT * INTO v_reward FROM public.loyalty_rewards WHERE claim_code = v_digits LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('found', false, 'validity', 'not_found', 'claim_code', v_digits, 'message', 'No reward coupon found for code ' || v_digits || '.');
    END IF;

    SELECT * INTO v_cust FROM public.loyalty_customers WHERE phone = v_reward.phone LIMIT 1;

    IF v_reward.status = 'claimed' THEN
        v_validity := 'claimed';
    ELSIF v_reward.expires_at <= now() THEN
        v_validity := 'expired';
    ELSE
        v_validity := 'valid';
    END IF;

    RETURN jsonb_build_object(
        'found', true,
        'validity', v_validity,
        'reward_id', v_reward.id,
        'claim_code', v_reward.claim_code,
        'level_number', v_reward.level_number,
        'phone', v_reward.phone,
        'customer_name', COALESCE(v_cust.name, 'Customer'),
        'total_stamps', COALESCE(v_cust.total_stamps, 0),
        'live_gift_title', COALESCE(v_settings.current_gift_title, 'Tempered Glass'),
        'claimed_gift_title', v_reward.claimed_gift_title,
        'earned_at', v_reward.earned_at,
        'expires_at', v_reward.expires_at,
        'claimed_at', v_reward.claimed_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_loyalty_check_coupon(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_check_coupon(TEXT) TO authenticated;

-- H. Admin: Mark Coupon Used / Claimed (snapshots live current_gift_title at redemption time)
CREATE OR REPLACE FUNCTION public.admin_loyalty_redeem_coupon(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_digits TEXT := right(regexp_replace(COALESCE(p_code, ''), '\D', '', 'g'), 6);
    v_reward public.loyalty_rewards%ROWTYPE;
    v_settings public.loyalty_settings%ROWTYPE;
    v_gift TEXT;
BEGIN
    IF NOT public.is_mkart_admin() THEN
        RAISE EXCEPTION 'Unauthorized: MKart Admin sign-in required.';
    END IF;
    IF v_digits !~ '^[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid 6-digit code.';
    END IF;

    SELECT * INTO v_reward FROM public.loyalty_rewards WHERE claim_code = v_digits FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Coupon code not found.';
    END IF;
    IF v_reward.status = 'claimed' THEN
        RAISE EXCEPTION 'This coupon was already claimed on %.', to_char(v_reward.claimed_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH12:MI AM');
    END IF;
    IF v_reward.expires_at <= now() THEN
        RAISE EXCEPTION 'This coupon expired on %.', to_char(v_reward.expires_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY');
    END IF;

    SELECT * INTO v_settings FROM public.loyalty_settings WHERE id = 'default' LIMIT 1;
    v_gift := COALESCE(NULLIF(trim(v_settings.current_gift_title), ''), 'Tempered Glass');

    UPDATE public.loyalty_rewards
    SET status = 'claimed',
        claimed_at = timezone('utc', now()),
        claimed_gift_title = v_gift
    WHERE id = v_reward.id;

    RETURN jsonb_build_object(
        'ok', true,
        'claim_code', v_digits,
        'claimed_gift_title', v_gift,
        'phone', v_reward.phone,
        'level_number', v_reward.level_number
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_loyalty_redeem_coupon(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_redeem_coupon(TEXT) TO authenticated;

-- I. Admin: Clear or Reset Customer MPIN
CREATE OR REPLACE FUNCTION public.admin_loyalty_reset_mpin(p_phone TEXT, p_new_mpin TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_phone TEXT := public.loyalty_normalize_phone(p_phone);
    v_pin TEXT := NULLIF(trim(COALESCE(p_new_mpin, '')), '');
BEGIN
    IF NOT public.is_mkart_admin() THEN
        RAISE EXCEPTION 'Unauthorized: MKart Admin sign-in required.';
    END IF;
    IF v_phone !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'Invalid phone number.';
    END IF;
    IF v_pin IS NOT NULL AND v_pin !~ '^[0-9]{4}$' THEN
        RAISE EXCEPTION 'MPIN must be 4 digits (or leave empty to clear).';
    END IF;

    UPDATE public.loyalty_customers
    SET mpin = v_pin,
        mpin_set_at = CASE WHEN v_pin IS NULL THEN NULL ELSE timezone('utc', now()) END,
        updated_at = timezone('utc', now())
    WHERE phone = v_phone;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Customer not found.';
    END IF;

    RETURN jsonb_build_object('ok', true, 'phone', v_phone, 'mpin', v_pin);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_loyalty_reset_mpin(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_loyalty_reset_mpin(TEXT, TEXT) TO authenticated;
