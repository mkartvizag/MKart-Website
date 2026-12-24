-- ==============================================================================
-- MKART WEBSITE: SUPABASE E-COMMERCE PRODUCTS SCHEMA & SEED DATA (CUSTOMER ONLY)
-- Run this in your Supabase Project Dashboard -> SQL Editor -> Click 'Run'
-- ==============================================================================

-- 1. Create the products table
CREATE TABLE IF NOT EXISTS public.products (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    brand TEXT NOT NULL,
    selling_price NUMERIC NOT NULL CHECK (selling_price >= 0),
    mrp NUMERIC NOT NULL CHECK (mrp >= 0),
    discount_percent INTEGER GENERATED ALWAYS AS (
        CASE WHEN mrp > 0 AND mrp > selling_price THEN ROUND(((mrp - selling_price) / mrp) * 100) ELSE 0 END
    ) STORED,
    rating NUMERIC(2,1) DEFAULT 4.5,
    rating_count INTEGER DEFAULT 1,
    badge TEXT DEFAULT 'NEW',
    stock_status TEXT DEFAULT 'in_stock' CHECK (stock_status IN ('in_stock', 'low_stock', 'out_of_stock')),
    image TEXT NOT NULL,
    images JSONB DEFAULT '[]'::jsonb,
    highlights JSONB DEFAULT '[]'::jsonb,
    specs JSONB DEFAULT '{}'::jsonb,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- In case table already exists, add the images column
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;

-- 1B. Admin whitelist & helper function for authenticated Store Owners
CREATE TABLE IF NOT EXISTS public.admin_users (
    email TEXT PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Add your Supabase Auth admin email here (and create this user in Authentication -> Users)
-- INSERT INTO public.admin_users (email) VALUES ('your-admin@example.com') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_mkart_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT auth.role() = 'authenticated'
       AND EXISTS (
           SELECT 1
           FROM public.admin_users u
           WHERE lower(u.email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
       );
$$;

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

-- 3. Policy: Allow public read-only access for website visitors
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public read access to products') THEN
        CREATE POLICY "Allow public read access to products" 
        ON public.products 
        FOR SELECT 
        USING (true);
    END IF;
END $$;

-- 4. Policy: Restrict product writes strictly to authenticated admins
DROP POLICY IF EXISTS "Allow local admin writes" ON public.products;
DROP POLICY IF EXISTS "Allow authenticated admin writes to products" ON public.products;
CREATE POLICY "Allow authenticated admin writes to products"
ON public.products
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- ==============================================================================
-- SUPABASE STORAGE BUCKET: 'products' (FOR PHOTO UPLOADS)
-- ==============================================================================
-- 5. Create a public storage bucket named 'products'
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'products', 
    'products', 
    true, 
    5242880, 
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 6. Storage Policies: Public read, admin-only upload/update/delete
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public Access products bucket') THEN
        CREATE POLICY "Public Access products bucket" 
        ON storage.objects FOR SELECT 
        USING (bucket_id = 'products');
    END IF;
END $$;

DROP POLICY IF EXISTS "Allow uploads to products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow updates to products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Allow deletes to products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Admin update products bucket" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete products bucket" ON storage.objects;

CREATE POLICY "Admin upload products bucket"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'products' AND public.is_mkart_admin());

CREATE POLICY "Admin update products bucket"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'products' AND public.is_mkart_admin());

CREATE POLICY "Admin delete products bucket"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'products' AND public.is_mkart_admin());

-- 7. Seed initial products data with up to 6 gallery images
INSERT INTO public.products (id, title, slug, category, brand, selling_price, mrp, rating, rating_count, badge, stock_status, image, images, highlights, specs, description)
VALUES
(
    'mk-cs-01',
    'MagSafe Frosted Matte Shockproof Case',
    'magsafe-frosted-matte-case',
    'Cases & Covers',
    'Apple / Samsung / OnePlus',
    299,
    799,
    4.8,
    142,
    'BESTSELLER',
    'in_stock',
    'images/category-cases-v2.png',
    '["images/category-cases-v2.png", "images/cases.png", "images/category-cases-v2.png"]'::jsonb,
    '["Strong MagSafe Magnetic Ring for wireless charging & car mounts", "Translucent frosted smoke matte back (Anti-fingerprint)", "Military-grade shockproof corner airbags for drop protection"]'::jsonb,
    '{"Material": "Rigid Polycarbonate + Flexible Shockproof TPU", "Compatibility": "iPhone 13 to 16 Pro Max / Galaxy S23-S25 / OnePlus", "Bezel Height": "1.2mm raised screen edge & 0.8mm camera ring", "Warranty": "3 Months Replacement against manufacturing defects", "Colors Available": "Matte Smoke Black, Titanium Blue, Deep Emerald"}'::jsonb,
    'Premium tactical protective case engineered for everyday drop security without adding bulk. Features strong magnetic alignment for MagSafe wireless charging, car holders, and card wallets.'
),
(
    'mk-ch-02',
    '65W GaN Dual-Port Ultra Fast Wall Charger',
    '65w-gan-dual-port-fast-charger',
    'Fast Chargers',
    'MKart Pro',
    599,
    1499,
    4.9,
    218,
    'HOT DEAL',
    'in_stock',
    'images/category-charging-v2.png',
    '["images/category-charging-v2.png", "images/chargers.png", "images/category-charging-v2.png"]'::jsonb,
    '["Next-Gen GaN Technology: 50% smaller with higher energy efficiency", "Dual Ports: 1x 65W USB-C Power Delivery + 1x Quick Charge 3.0 USB-A", "Smart Temperature Management & Over-voltage surge protection"]'::jsonb,
    '{"Total Output": "65W Max Fast Charging", "Port 1 (Type-C)": "5V/3A, 9V/3A, 12V/3A, 15V/3A, 20V/3.25A (65W Max)", "Port 2 (USB-A)": "5V/3A, 9V/2A, 12V/1.5A (18W QC3.0)", "Device Support": "iPhones, Samsung Super Fast Charge, MacBooks, Tablets", "Warranty": "1 Year Replacement Warranty"}'::jsonb,
    'Charge your smartphone from 0% to 70% in just 30 minutes. Powered by Gallium Nitride (GaN) semiconductors for ultra-cool, ultra-compact high-speed power delivery.'
),
(
    'mk-sg-03',
    '9H Privacy Matte Anti-Peeping Tempered Glass',
    '9h-privacy-matte-tempered-glass',
    'Screen Protectors',
    'ArmorGuard',
    149,
    499,
    4.7,
    95,
    'POPULAR',
    'in_stock',
    'images/screen_guards.png',
    '["images/screen_guards.png", "images/category-cases-v2.png"]'::jsonb,
    '["28-degree private viewing angle — blocks side snooping on buses/crowds", "Silky matte anti-glare finish: no sun glare & no fingerprint smudges", "Free precision installation in store at our Gajuwaka branch"]'::jsonb,
    '{"Hardness Rating": "9H Diamond-level Scratch Resistance", "Coating": "Electrolytic Oleophobic Hydrophobic Coating", "Edge Profile": "2.5D Curved Polished Edges (Zero Sharpness)", "Touch Sensitivity": "100% Native Touch Response (Gaming Friendly)", "Installation": "Bubble-Free Alignment (Done Free In-Store)"}'::jsonb,
    'Keep your banking passwords, private chats, and personal data secure from wandering eyes. Only direct screen viewers see crystal clear display; side views see complete black.'
),
(
    'mk-au-04',
    'BassPro Wireless Neckband with 40H Playtime',
    'basspro-wireless-neckband-40h',
    'Audio & Speakers',
    'boAt / Noise / Generic',
    499,
    1699,
    4.6,
    180,
    'VALUE BUY',
    'in_stock',
    'images/category-audio-v2.png',
    '["images/category-audio-v2.png", "images/category-smart-v2.png"]'::jsonb,
    '["40 Hours continuous playback on a single charge", "ASAP Charge: 10 minutes charging gives 10 hours of music", "Dual Mic Environmental Noise Cancellation (ENC) for clear calling"]'::jsonb,
    '{"Drivers": "12mm Neodymium Dynamic Bass Boost Drivers", "Bluetooth": "Bluetooth v5.3 (10m range, Low Latency 50ms Gaming Mode)", "Water Resistance": "IPX5 Sweat & Water Resistant", "Controls": "Inline Volume, Track & Voice Assistant Button", "Warranty": "6 Months Replacement"}'::jsonb,
    'Ergonomic silicone neckband designed for all-day workouts, commute, and business calling with thumping deep bass and crystal clear microphones.'
),
(
    'mk-gd-05',
    'Mini Pocket Bluetooth Thermal Printer (Inkless)',
    'mini-pocket-thermal-printer-inkless',
    'Smart Gadgets',
    'MKart Tech',
    899,
    1999,
    4.8,
    110,
    'TRENDING',
    'in_stock',
    'images/hero-slider/mini-printer.png',
    '["images/hero-slider/mini-printer.png", "images/gadgets.png"]'::jsonb,
    '["100% Inkless Thermal Printing — never buy expensive ink or toner!", "Connects to Android and iPhone via Bluetooth in seconds", "Includes 3 free thermal paper rolls in the box"]'::jsonb,
    '{"Print Technology": "Direct Thermal (203 DPI Black & White)", "Battery": "1200mAh Built-in Rechargeable (USB Type-C Charging)", "Print Width": "57mm Paper Width", "App Functions": "Print Study Notes, To-Do Lists, Photos, Labels, Barcodes", "Dimensions": "8.5 x 8.5 x 4.0 cm (Ultra Compact Pocket Size)"}'::jsonb,
    'The viral pocket printer seen all over Instagram! Perfect for students, shop owners, to-do list lovers, and scrapbooking. No ink required ever.'
),
(
    'mk-sw-06',
    'Smart Watch Ultra 2 with Bluetooth HD Calling',
    'smart-watch-ultra-2-bluetooth-calling',
    'Smart Gadgets',
    'Ultra Series',
    999,
    2999,
    4.7,
    240,
    'HOT DEAL',
    'in_stock',
    'images/category-smart-v2.png',
    '["images/category-smart-v2.png", "images/gadgets.png"]'::jsonb,
    '["Large 2.01-inch HD Infinite Display with smooth touch", "Bluetooth calling directly from your wrist (Built-in mic & speaker)", "Health Tracking: Heart rate, SpO2, sleep monitoring & sports modes"]'::jsonb,
    '{"Display": "2.01 inch IPS HD Display (320x385 pixels)", "Battery Life": "Up to 4-5 Days on single charge (Wireless Magnetic Charger)", "Build": "Titanium-finish zinc alloy casing + Ocean Silicone Strap", "Compatibility": "Compatible with all Android and iOS devices", "Warranty": "6 Months Store Warranty"}'::jsonb,
    'Full-featured flagship look with Bluetooth dialing, call logs, WhatsApp message previews, customizable watch faces, and daily health tracking.'
),
(
    'mk-hd-07',
    'Magnetic 360° Rotating Car Dashboard Mount',
    'magnetic-360-car-dashboard-mount',
    'Holders & Stands',
    'GripMax',
    249,
    699,
    4.6,
    88,
    'BEST VALUE',
    'in_stock',
    'images/category-holders-v2.png',
    '["images/category-holders-v2.png", "images/gadgets.png"]'::jsonb,
    '["6x N52 Neodymium Magnets — phone won''t fall even on speed breakers", "360-degree alloy ball joint for landscape GPS & portrait calling", "Strong industrial 3M VHB adhesive base leaves no residue"]'::jsonb,
    '{"Body Material": "Aircraft-grade Aluminum Alloy + Soft Silicone Pad", "Mount Placement": "Car Dashboard, Windshield, Office Workstation", "Weight Capacity": "Holds phones up to 450 grams securely", "In The Box": "1x Car Mount, 2x Ultra-thin Metal Plates, 1x Extra 3M Pad"}'::jsonb,
    'Effortlessly mount your smartphone with one hand. Sleek metallic design matches any car interior and provides rock-solid phone stabilization for GPS navigation.'
),
(
    'mk-cb-08',
    '100W PD Braided Fast Charging Type-C to Type-C (1.5m)',
    '100w-pd-braided-type-c-cable',
    'Fast Chargers',
    'VoltCraft',
    199,
    599,
    4.9,
    315,
    'ESSENTIAL',
    'in_stock',
    'images/chargers.png',
    '["images/chargers.png", "images/category-charging-v2.png"]'::jsonb,
    '["Supports 100W Power Delivery (5A Max) for Laptops, iPads & Phones", "Double-braided high-density nylon with 25,000+ bend lifespan", "Built-in E-Marker smart chip prevents battery degradation"]'::jsonb,
    '{"Connector Type": "USB-C to USB-C (Reversible)", "Max Power": "100W (20V / 5A)", "Cable Length": "1.5 Meters (Perfect length for car & bed)", "Data Transfer Rate": "480 Mbps high-speed data sync", "Warranty": "6 Months Replacement"}'::jsonb,
    'Never struggle with flimsy cables again. Heavy-duty zinc-alloy connectors with reinforced strain relief ensure ultra-fast and reliable charging for all your USB-C devices.'
)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- CUSTOMER ORDERS TABLE (FOR MOBILE APP & WEB CHECKOUT)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
    order_id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    delivery_type TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    utr_ref TEXT DEFAULT '',
    order_status TEXT DEFAULT 'Order Placed',
    total_amount NUMERIC NOT NULL,
    address_text TEXT NOT NULL,
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public order creation" ON public.orders;
DROP POLICY IF EXISTS "Allow reading orders" ON public.orders;
DROP POLICY IF EXISTS "Allow updating orders from admin" ON public.orders;
DROP POLICY IF EXISTS "Allow deleting orders from admin" ON public.orders;
DROP POLICY IF EXISTS "Admin full access orders" ON public.orders;

CREATE POLICY "Admin full access orders"
ON public.orders
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

-- Safe phone-filtered order tracker lookup for customers (prevents dumping all orders PII)
CREATE OR REPLACE FUNCTION public.get_orders_by_phone(p_phone TEXT)
RETURNS SETOF public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_phone TEXT;
BEGIN
    v_clean_phone := right(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), 10);
    IF length(v_clean_phone) <> 10 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT *
    FROM public.orders o
    WHERE right(regexp_replace(COALESCE(o.phone, ''), '\D', '', 'g'), 10) = v_clean_phone
    ORDER BY o.created_at DESC
    LIMIT 25;
END;
$$;

REVOKE ALL ON FUNCTION public.get_orders_by_phone(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_orders_by_phone(TEXT) TO anon, authenticated;

-- Server-validated customer order placement (checks stock, rejects COD, enforces coupon rules)
CREATE OR REPLACE FUNCTION public.place_mkart_order(p_order JSONB)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order_id TEXT;
    v_name TEXT;
    v_phone TEXT;
    v_delivery TEXT;
    v_pay_method TEXT;
    v_pay_status TEXT;
    v_address TEXT;
    v_items JSONB;
    v_item JSONB;
    v_prod public.products%ROWTYPE;
    v_qty INTEGER;
    v_line_subtotal NUMERIC := 0;
    v_server_subtotal NUMERIC := 0;
    v_eligible_subtotal NUMERIC := 0;
    v_client_total NUMERIC;
    v_coupon_code TEXT;
    v_cfg JSONB;
    v_coupon JSONB := NULL;
    v_prod_ids JSONB := '[]'::jsonb;
    v_allowed_dels JSONB := '[]'::jsonb;
    v_allowed_pays JSONB := '[]'::jsonb;
    v_min_amt NUMERIC := 0;
    v_flat_disc NUMERIC := 0;
    v_pct_disc NUMERIC := 0;
    v_max_disc NUMERIC := 0;
    v_coupon_discount NUMERIC := 0;
    v_pincode TEXT := '';
    v_free_pins JSONB := '["530026","530011","530012","530014","530015","530031","530032","530044","530046"]'::jsonb;
    v_delivery_fee_cfg NUMERIC := 49;
    v_delivery_fee_ap_cfg NUMERIC := 99;
    v_delivery_fee_nat_cfg NUMERIC := 199;
    v_addr_norm TEXT := '';
    v_pin_num INTEGER := 0;
    v_is_ap_pin BOOLEAN := FALSE;
    v_has_out_ap_area BOOLEAN := FALSE;
    v_has_ap_out_vizag BOOLEAN := FALSE;
    v_has_vizag_far BOOLEAN := FALSE;
    v_has_local_area BOOLEAN := FALSE;
    v_delivery_fee NUMERIC := 0;
    v_final_total NUMERIC;
    v_inserted public.orders%ROWTYPE;
BEGIN
    v_order_id := NULLIF(trim(COALESCE(p_order ->> 'order_id', '')), '');
    v_name := trim(COALESCE(p_order ->> 'customer_name', ''));
    v_phone := right(regexp_replace(COALESCE(p_order ->> 'phone', ''), '\D', '', 'g'), 10);
    v_delivery := trim(COALESCE(p_order ->> 'delivery_type', 'HOME_DELIVERY'));
    v_pay_method := trim(COALESCE(p_order ->> 'payment_method', 'UPI_DIRECT'));
    v_address := trim(COALESCE(p_order ->> 'address_text', ''));
    v_items := COALESCE(p_order -> 'items_json', '[]'::jsonb);
    v_coupon_code := upper(trim(COALESCE(p_order ->> 'coupon_code', '')));
    v_pincode := right(regexp_replace(COALESCE(NULLIF(trim(COALESCE(p_order ->> 'pincode', '')), ''), COALESCE(substring(v_address from '(\d{6})\s*$'), '')), '\D', '', 'g'), 6);

    IF v_order_id IS NULL OR length(v_name) = 0 OR length(v_phone) <> 10 OR length(v_address) = 0 THEN
        RAISE EXCEPTION 'Invalid customer or address details';
    END IF;

    IF v_pay_method = 'CASH_ON_DELIVERY' THEN
        RAISE EXCEPTION 'Cash on Delivery is currently unavailable';
    END IF;

    IF v_pay_method = 'PAY_AT_STORE' AND v_delivery <> 'STORE_PICKUP' THEN
        RAISE EXCEPTION 'Pay at Store requires Store Pickup fulfillment';
    END IF;

    IF jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 THEN
        RAISE EXCEPTION 'Order must contain at least one item';
    END IF;

    SELECT config_json INTO v_cfg FROM public.app_config WHERE id = 'mobile_store_config' LIMIT 1;

    IF v_cfg IS NOT NULL THEN
        IF (v_cfg ? 'delivery_fee') AND COALESCE(v_cfg ->> 'delivery_fee', '') ~ '^\d+(\.\d+)?$' THEN
            v_delivery_fee_cfg := GREATEST(0, (v_cfg ->> 'delivery_fee')::NUMERIC);
        END IF;
        IF (v_cfg ? 'delivery_fee_ap') AND COALESCE(v_cfg ->> 'delivery_fee_ap', '') ~ '^\d+(\.\d+)?$' THEN
            v_delivery_fee_ap_cfg := GREATEST(0, (v_cfg ->> 'delivery_fee_ap')::NUMERIC);
        END IF;
        IF (v_cfg ? 'delivery_fee_national') AND COALESCE(v_cfg ->> 'delivery_fee_national', '') ~ '^\d+(\.\d+)?$' THEN
            v_delivery_fee_nat_cfg := GREATEST(0, (v_cfg ->> 'delivery_fee_national')::NUMERIC);
        END IF;
        IF jsonb_typeof(v_cfg -> 'free_delivery_pincodes') = 'array' AND jsonb_array_length(v_cfg -> 'free_delivery_pincodes') > 0 THEN
            v_free_pins := v_cfg -> 'free_delivery_pincodes';
        END IF;
    END IF;

    v_addr_norm := trim(regexp_replace(lower(v_address), '[^a-z0-9\s]+', ' ', 'g'));
    v_has_out_ap_area := v_addr_norm ~ '\y(hyderabad|secunderabad|telangana|warangal|karimnagar|nizamabad|khammam|mahabubnagar|nalgonda|rangareddy|bangalore|bengaluru|karnataka|mysore|mangalore|chennai|tamil nadu|coimbatore|madurai|mumbai|pune|maharashtra|nagpur|delhi|new delhi|noida|gurgaon|gurugram|kolkata|west bengal|odisha|orissa|bhubaneswar|cuttack|berhampur|kerala|kochi|gujarat|ahmedabad|jaipur|rajasthan|lucknow|patna|bhopal|indore|chandigarh|goa|puducherry|pondicherry)\y';
    v_has_ap_out_vizag := v_addr_norm ~ '\y(anakapalle|anakapalli|narsipatnam|tuni|yelamanchili|chintapalli|araku|paderu|sabbavaram|atchutapuram|kothavalasa|vizianagaram|bobbili|parvathipuram|salur|srikakulam|palasa|amadalavalasa|rajam|kakinada|rajahmundry|rajamahendravaram|amalapuram|peddapuram|vijayawada|guntur|tenali|mangalagiri|machilipatnam|gudivada|nuzvid|eluru|bhimavaram|tadepalligudem|tanuku|palakollu|ongole|chirala|nellore|kavali|gudur|tirupati|chittoor|madanapalle|srikalahasti|kadapa|proddatur|rajampet|kurnool|nandyal|adoni|anantapur|hindupur|dharmavaram|kadiri|tadpatri)\y';
    v_has_vizag_far := v_addr_norm ~ '\y(madhurawada|rushikonda|yendada|kommadi|bheemili|bhimili|pendurthi|mvp|seethammadhara|maddilapalem|siripuram|rk beach|beach road|lawsons bay|jagadamba|dwaraka|asilmetta|akkayyapalem|simhachalam|gopalapatnam|nad|marripalem|kapparada|tagarapuvalasa|parawada)\y';
    v_has_local_area := v_addr_norm ~ '\y(gajuwaka|old gajuwaka|new gajuwaka|indira nagar|malkapuram|kurmannapalem|duvvada|pedagantyada|ukkunagaram|steel plant|scindia|sriharipuram|mindi|bhpv|sheela nagar|vadlapudi|gangavaram|auto nagar|coromandel|dockyard|gandhigram|chaitanya nagar|chinagantyada|kanithi)\y';

    IF length(v_pincode) = 6 THEN
        v_pin_num := v_pincode::INTEGER;
        v_is_ap_pin := (v_pin_num BETWEEN 515000 AND 535999);
    END IF;

    IF v_delivery = 'HOME_DELIVERY' THEN
        IF v_has_out_ap_area OR (length(v_pincode) = 6 AND NOT v_is_ap_pin) THEN
            v_delivery_fee := v_delivery_fee_nat_cfg;
        ELSIF v_has_ap_out_vizag OR (length(v_pincode) = 6 AND v_is_ap_pin AND left(v_pincode, 3) <> '530') THEN
            v_delivery_fee := v_delivery_fee_ap_cfg;
        ELSIF length(v_pincode) = 6 AND (v_free_pins ? v_pincode) AND NOT v_has_vizag_far AND v_has_local_area THEN
            v_delivery_fee := 0;
        ELSE
            v_delivery_fee := v_delivery_fee_cfg;
        END IF;
    END IF;

    IF v_coupon_code <> '' THEN
        IF v_cfg IS NOT NULL AND jsonb_typeof(v_cfg -> 'coupons') = 'array' THEN
            SELECT elem INTO v_coupon
            FROM jsonb_array_elements(v_cfg -> 'coupons') AS elem
            WHERE upper(COALESCE(elem ->> 'code', '')) = v_coupon_code
              AND COALESCE((elem ->> 'active')::BOOLEAN, true)
            LIMIT 1;
        END IF;

        IF v_coupon IS NOT NULL THEN
            v_allowed_dels := COALESCE(v_coupon -> 'allowedDeliveryTypes', '[]'::jsonb);
            IF jsonb_typeof(v_allowed_dels) = 'array' AND jsonb_array_length(v_allowed_dels) > 0 AND NOT (v_allowed_dels ? v_delivery) THEN
                RAISE EXCEPTION 'Coupon % is not valid for %', v_coupon_code, v_delivery;
            END IF;

            v_allowed_pays := COALESCE(v_coupon -> 'allowedPaymentMethods', '[]'::jsonb);
            IF jsonb_typeof(v_allowed_pays) = 'array' AND jsonb_array_length(v_allowed_pays) > 0
               AND NOT ((v_allowed_pays ? v_pay_method) OR (v_pay_method = 'PAYU' AND v_allowed_pays ? 'UPI_DIRECT')) THEN
                RAISE EXCEPTION 'Coupon % is not valid for %', v_coupon_code, v_pay_method;
            END IF;

            v_prod_ids := COALESCE(v_coupon -> 'productIds', '[]'::jsonb);
        END IF;
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_items)
    LOOP
        v_qty := GREATEST(1, COALESCE((v_item ->> 'quantity')::INTEGER, 1));
        SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'productId') LIMIT 1;
        IF FOUND THEN
            IF v_prod.stock_status = 'out_of_stock' THEN
                RAISE EXCEPTION 'Product % is out of stock', v_prod.title;
            END IF;
            v_line_subtotal := v_prod.selling_price * v_qty;
        ELSE
            v_line_subtotal := GREATEST(0, COALESCE((v_item ->> 'unitPrice')::NUMERIC, 0)) * v_qty;
        END IF;
        v_server_subtotal := v_server_subtotal + v_line_subtotal;

        IF v_coupon IS NOT NULL THEN
            IF jsonb_typeof(v_prod_ids) <> 'array' OR jsonb_array_length(v_prod_ids) = 0 OR (v_prod_ids ? COALESCE(v_item ->> 'productId', '')) THEN
                v_eligible_subtotal := v_eligible_subtotal + v_line_subtotal;
            END IF;
        END IF;
    END LOOP;

    v_client_total := GREATEST(0, COALESCE((p_order ->> 'total_amount')::NUMERIC, v_server_subtotal));

    IF v_coupon IS NOT NULL THEN
        v_min_amt := COALESCE((v_coupon ->> 'minOrderAmount')::NUMERIC, 0);
        IF v_eligible_subtotal <= 0 OR v_eligible_subtotal < v_min_amt THEN
            RAISE EXCEPTION 'Coupon % minimum eligible order amount not met', v_coupon_code;
        END IF;
        v_flat_disc := GREATEST(0, COALESCE((v_coupon ->> 'flatDiscount')::NUMERIC, 0));
        v_pct_disc := GREATEST(0, LEAST(100, COALESCE((v_coupon ->> 'percentDiscount')::NUMERIC, 0)));
        v_max_disc := GREATEST(0, COALESCE((v_coupon ->> 'maxDiscount')::NUMERIC, 0));
        v_coupon_discount := CASE WHEN v_pct_disc > 0 THEN (v_eligible_subtotal * v_pct_disc) / 100.0 ELSE v_flat_disc END;
        IF v_max_disc > 0 THEN
            v_coupon_discount := LEAST(v_coupon_discount, v_max_disc);
        END IF;
        v_coupon_discount := LEAST(v_coupon_discount, v_eligible_subtotal);
        v_final_total := GREATEST(ROUND(v_server_subtotal - v_coupon_discount), 1) + ROUND(v_delivery_fee);
    ELSIF v_coupon_code <> '' THEN
        RAISE EXCEPTION 'Coupon % is invalid or inactive', v_coupon_code;
    ELSIF p_order ? 'pincode' THEN
        v_final_total := GREATEST(ROUND(v_server_subtotal), 1) + ROUND(v_delivery_fee);
    ELSE
        -- Backward-compatible guard for older v2.0.1 app builds without coupon_code / pincode fields
        v_final_total := GREATEST(ROUND(LEAST(v_server_subtotal, GREATEST(v_client_total, v_server_subtotal - GREATEST(200, v_server_subtotal * 0.25)))), 1) + ROUND(v_delivery_fee);
    END IF;

    v_pay_status := CASE
        WHEN v_pay_method = 'PAY_AT_STORE' THEN 'Pay at Store (Reserved)'
        WHEN v_pay_method = 'PAYU' THEN 'Payment Pending (PayU)'
        WHEN v_delivery = 'STORE_PICKUP' THEN 'UPI Paid (Show Screenshot at Store)'
        ELSE 'UPI Paid (Verification Within 2 Hrs)'
    END;

    INSERT INTO public.orders (
        order_id, customer_name, phone, delivery_type, payment_method,
        payment_status, utr_ref, order_status, total_amount, address_text, items_json
    )
    VALUES (
        v_order_id, v_name, v_phone, v_delivery, v_pay_method,
        v_pay_status, '', 'Order Placed', v_final_total, v_address, v_items
    )
    RETURNING * INTO v_inserted;

    RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.place_mkart_order(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_mkart_order(JSONB) TO anon, authenticated;

-- ==============================================================================
-- LIVE APP CONTROL CONFIG (CONTROLS ANDROID & iOS USER APPS FROM ADMIN)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.app_config (
    id TEXT PRIMARY KEY,
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Allow public read app_config') THEN
        CREATE POLICY "Allow public read app_config"
        ON public.app_config
        FOR SELECT
        USING (true);
    END IF;
END $$;

DROP POLICY IF EXISTS "Allow admin write app_config" ON public.app_config;
DROP POLICY IF EXISTS "Admin write app_config" ON public.app_config;
CREATE POLICY "Admin write app_config"
ON public.app_config
FOR ALL
TO authenticated
USING (public.is_mkart_admin())
WITH CHECK (public.is_mkart_admin());

INSERT INTO public.app_config (id, config_json)
VALUES (
    'mobile_store_config',
    '{
      "store_open": true,
      "announcement_banner": "15-Min Express Store Pickup Open at Old Gajuwaka • Best Local Prices",
      "store_timings": "9:00 AM - 10:00 PM (Open All 7 Days)",
      "store_phone": "+919966258855",
      "whatsapp_number": "919966258855",
      "store_email": "sales@mkartvizag.in",
      "store_address": "Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026",
      "merchant_upi_id": "Vyapar.175694221031@hdfcbank",
      "merchant_code": "8999",
      "delivery_fee": 49,
      "delivery_fee_ap": 99,
      "delivery_fee_national": 199,
      "free_delivery_pincodes": ["530026", "530011", "530012", "530014", "530015", "530031", "530032", "530044", "530046"],
      "latest_version_code": 3,
      "latest_version_name": "2.0.1",
      "android_update_url": "https://www.mkartvizag.in/downloads/MKartStore.apk",
      "ios_update_url": "https://www.mkartvizag.in/#download-app",
      "update_notes": "Clean product cards, background auto-sync & auto-update delivery",
      "coupons": [
        {"code": "MKART50", "title": "Flat ₹50 OFF", "description": "Valid on orders ₹599 & above", "minOrderAmount": 599, "flatDiscount": 50, "percentDiscount": 0, "maxDiscount": 50, "active": true},
        {"code": "UPI30", "title": "Instant ₹30 OFF", "description": "Special Gajuwaka launch offer on ₹349+", "minOrderAmount": 349, "flatDiscount": 30, "percentDiscount": 0, "maxDiscount": 30, "active": true},
        {"code": "MEGA10", "title": "Extra 10% OFF", "description": "Save up to ₹150 on orders ₹999+", "minOrderAmount": 999, "flatDiscount": 0, "percentDiscount": 10, "maxDiscount": 150, "active": true}
      ],
      "hero_banners": [
        {"id": "banner-flash", "tag": "FLASH DEAL • VIZAG", "title": "MagSafe & Armor Cases", "subtitle": "Drop-tested protection starting at ₹299", "ctaText": "Shop Cases", "targetCategory": "Cases & Covers", "imagePath": "images/category-cases-v2.png", "gradientStartHex": 4279179050, "gradientEndHex": 4280166715},
        {"id": "banner-power", "tag": "65W GAN POWER", "title": "Super Fast Charging Fest", "subtitle": "GaN Chargers & 100W Braided Cables • Up to 67% OFF", "ctaText": "Explore Chargers", "targetCategory": "Fast Chargers", "imagePath": "images/category-charging-v2.png", "gradientStartHex": 4286520605, "gradientEndHex": 4293263360},
        {"id": "banner-pickup", "tag": "15-MIN STORE PICKUP", "title": "Old Gajuwaka Express", "subtitle": "Order on app, pick up in 15 mins • Free Tempered Glass Fit", "ctaText": "Browse Gadgets", "targetCategory": "Smart Gadgets", "imagePath": "images/category-smart-v2.png", "gradientStartHex": 4280171146, "gradientEndHex": 4280841456}
      ]
    }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- DIGITAL LOYALTY PROGRAM (See supabase-loyalty-schema.sql for standalone script)
-- ==============================================================================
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
CREATE POLICY "Allow public read loyalty_settings" ON public.loyalty_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin write loyalty_settings" ON public.loyalty_settings;
CREATE POLICY "Admin write loyalty_settings" ON public.loyalty_settings FOR ALL TO authenticated
USING (public.is_mkart_admin()) WITH CHECK (public.is_mkart_admin());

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
CREATE POLICY "Admin full access loyalty_customers" ON public.loyalty_customers FOR ALL TO authenticated
USING (public.is_mkart_admin()) WITH CHECK (public.is_mkart_admin());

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
CREATE POLICY "Admin full access loyalty_visits" ON public.loyalty_visits FOR ALL TO authenticated
USING (public.is_mkart_admin()) WITH CHECK (public.is_mkart_admin());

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
CREATE POLICY "Admin full access loyalty_rewards" ON public.loyalty_rewards FOR ALL TO authenticated
USING (public.is_mkart_admin()) WITH CHECK (public.is_mkart_admin());
