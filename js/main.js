document.addEventListener('DOMContentLoaded', () => {
    // 1. Mobile Menu Toggle
    const mobileToggle = document.querySelector('.mobile-toggle');
    const navMenu = document.querySelector('.nav-menu');
    const toggleIcon = mobileToggle.querySelector('i');

    mobileToggle.addEventListener('click', () => {
        navMenu.classList.toggle('active');
        
        // Change icon from bars to times
        if (navMenu.classList.contains('active')) {
            toggleIcon.classList.remove('fa-bars');
            toggleIcon.classList.add('fa-times');
        } else {
            toggleIcon.classList.remove('fa-times');
            toggleIcon.classList.add('fa-bars');
        }
    });

    // Close mobile menu when clicking a link
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (navMenu.classList.contains('active')) {
                navMenu.classList.remove('active');
                toggleIcon.classList.remove('fa-times');
                toggleIcon.classList.add('fa-bars');
            }
        });
    });

    // 2. Sticky Header Effect
    const header = document.querySelector('.header');
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    });

    // 3. Highlight Active Nav Link on Scroll
    const sections = document.querySelectorAll('section');
    
    window.addEventListener('scroll', () => {
        let current = '';
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            
            if (pageYOffset >= (sectionTop - sectionHeight / 3)) {
                current = section.getAttribute('id');
            }
        });
        
        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href').includes(current)) {
                link.classList.add('active');
            }
        });
    });

    // 4. Rotating Location Word in Hero Title
    const rotatingWord = document.getElementById('rotatingLocation');
    if (rotatingWord) {
        const locations = ['Gajuwaka', 'Visakhapatnam'];
        let index = 0;

        setInterval(() => {
            rotatingWord.classList.add('word-swap');
            setTimeout(() => {
                index = (index + 1) % locations.length;
                rotatingWord.textContent = locations[index];
                rotatingWord.classList.remove('word-swap');
            }, 400);
        }, 2200);
    }

    // 5. Scroll Animations with IntersectionObserver
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.15
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target); // Stop observing once it's visible
            }
        });
    }, observerOptions);

    const animatedElements = document.querySelectorAll('.animate-on-scroll');
    animatedElements.forEach(el => {
        observer.observe(el);
    });

    // 6. Hero Image Slider (Managed by js/trending-slider.js if present)
    if (!document.getElementById('trendingPromoBanner')) {
        const heroSlides = document.querySelectorAll('.hero-slide');
        if (heroSlides.length > 1) {
            let currentSlide = 0;
            setInterval(() => {
                heroSlides[currentSlide].classList.remove('active');
                currentSlide = (currentSlide + 1) % heroSlides.length;
                heroSlides[currentSlide].classList.add('active');
            }, 4000); // Change image every 4 seconds
        }
    }

    // 7. Register Service Worker for PWA support
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(err => {
            console.log('SW registration note:', err);
        });
    }

    // 8. iOS App Install Modal (works from Hero Slide 2 and Full-Screen Get App View)
    const iosInstallModal = document.getElementById('iosInstallModal');
    const iosTriggers = document.querySelectorAll('[data-open-ios], #openIosInstallBtn');
    const closeIosModalBtn = document.getElementById('closeIosModalBtn');
    const copyIosUrlBtn = document.getElementById('copyIosUrlBtn');
    const iosBrowserStatus = document.getElementById('iosBrowserStatus');

    if (iosInstallModal && iosTriggers.length) {
        const openIosDialog = () => {
            if (iosBrowserStatus) {
                const ua = navigator.userAgent || '';
                const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
                const isInApp = /Instagram|FBAN|FBAV|WhatsApp/i.test(ua);
                const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) && !isInApp;

                if (isIos && isInApp) {
                    iosBrowserStatus.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="color:#e60000;"></i><span>You are in an in-app browser. Copy this link and open it in <strong>Safari</strong> to install MKart on your Home Screen.</span>';
                } else if (isIos && isSafari) {
                    iosBrowserStatus.innerHTML = '<i class="fa-brands fa-safari" style="color:#0284c7;"></i><span>You are on <strong>iPhone/iPad Safari</strong>! Tap <strong>Share</strong> below &rarr; <strong>Add to Home Screen</strong> to install right now.</span>';
                } else if (isIos) {
                    iosBrowserStatus.innerHTML = '<i class="fa-brands fa-apple"></i><span>Open this page in <strong>Safari</strong> to add MKart Store to your Home Screen, or download the <strong>.IPA</strong> package below.</span>';
                } else {
                    iosBrowserStatus.innerHTML = '<i class="fa-brands fa-apple"></i><span>Open <strong>mkartvizag.in</strong> on your iPhone or iPad in Safari to install instantly, or download the <strong>.IPA</strong> package below.</span>';
                }
            }

            if (typeof iosInstallModal.showModal === 'function') {
                iosInstallModal.showModal();
            } else {
                iosInstallModal.setAttribute('open', 'open');
            }
        };

        iosTriggers.forEach(btn => btn.addEventListener('click', openIosDialog));

        if (closeIosModalBtn) {
            closeIosModalBtn.addEventListener('click', () => {
                iosInstallModal.close();
            });
        }

        iosInstallModal.addEventListener('click', (e) => {
            if (e.target === iosInstallModal) {
                iosInstallModal.close();
            }
        });

        if (copyIosUrlBtn) {
            copyIosUrlBtn.addEventListener('click', () => {
                const urlToCopy = window.location.origin + window.location.pathname;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(urlToCopy).then(() => {
                        copyIosUrlBtn.innerHTML = '<i class="fa-solid fa-check"></i> Link Copied! Paste in Safari';
                        setTimeout(() => {
                            copyIosUrlBtn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy Website Link for Safari';
                        }, 2500);
                    }).catch(() => {});
                }
            });
        }
    }

    // 9. Android APK Install Guide Modal
    const androidInstallModal = document.getElementById('androidInstallModal');
    const androidTriggers = document.querySelectorAll('[data-open-android-help], #openAndroidHelpBtn');
    const closeAndroidModalBtn = document.getElementById('closeAndroidModalBtn');

    if (androidInstallModal && androidTriggers.length) {
        const openAndroidDialog = () => {
            if (typeof androidInstallModal.showModal === 'function') {
                androidInstallModal.showModal();
            } else {
                androidInstallModal.setAttribute('open', 'open');
            }
        };

        androidTriggers.forEach(btn => btn.addEventListener('click', openAndroidDialog));

        if (closeAndroidModalBtn) {
            closeAndroidModalBtn.addEventListener('click', () => androidInstallModal.close());
        }

        androidInstallModal.addEventListener('click', (e) => {
            if (e.target === androidInstallModal) {
                androidInstallModal.close();
            }
        });
    }

    // 10. Top Hero Carousel (Slide 1: Store & Trending Deals <-> Slide 2: MKart App Showcase)
    const heroCarousel = document.getElementById('heroCarousel');
    const heroSlides = document.querySelectorAll('.hero-carousel-slide');
    const heroPills = document.querySelectorAll('.hero-carousel-pill');
    const heroPrevBtn = document.getElementById('heroPrevBtn');
    const heroNextBtn = document.getElementById('heroNextBtn');

    if (heroCarousel && heroSlides.length > 1) {
        let activeHeroIndex = 0;
        let heroAutoTimer = null;
        let isHeroPaused = false;
        const HERO_INTERVAL_MS = 7500;

        const goToHeroSlide = (index) => {
            activeHeroIndex = (index + heroSlides.length) % heroSlides.length;

            heroSlides.forEach((slide, idx) => {
                const isActive = idx === activeHeroIndex;
                slide.classList.toggle('is-active', isActive);
                slide.setAttribute('aria-hidden', String(!isActive));
            });

            heroPills.forEach((pill, idx) => {
                const isActive = idx === activeHeroIndex;
                pill.classList.toggle('is-active', isActive);
                pill.setAttribute('aria-selected', String(isActive));
            });
        };

        const startHeroAuto = () => {
            if (heroAutoTimer) clearInterval(heroAutoTimer);
            heroAutoTimer = setInterval(() => {
                const anyModalOpen = (iosInstallModal && iosInstallModal.open) ||
                    (androidInstallModal && androidInstallModal.open);
                if (!isHeroPaused && !anyModalOpen) {
                    goToHeroSlide(activeHeroIndex + 1);
                }
            }, HERO_INTERVAL_MS);
        };

        heroPills.forEach((pill) => {
            pill.addEventListener('click', () => {
                const target = Number(pill.getAttribute('data-hero-target') || 0);
                goToHeroSlide(target);
                startHeroAuto();
            });
        });

        if (heroPrevBtn) {
            heroPrevBtn.addEventListener('click', () => {
                goToHeroSlide(activeHeroIndex - 1);
                startHeroAuto();
            });
        }

        if (heroNextBtn) {
            heroNextBtn.addEventListener('click', () => {
                goToHeroSlide(activeHeroIndex + 1);
                startHeroAuto();
            });
        }

        heroCarousel.addEventListener('mouseenter', () => { isHeroPaused = true; });
        heroCarousel.addEventListener('mouseleave', () => { isHeroPaused = false; });

        // Full-Screen Single-Page Animated "Get App" Experience
        const appOverlay = document.getElementById('appExperienceOverlay');
        const closeAppExpBtn = document.getElementById('closeAppExpBtn');

        // Detect mobile OS so the matching download button highlights on mobile/QR scans
        if (appOverlay) {
            const ua = navigator.userAgent || '';
            const isIosDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            const isAndroidDevice = /Android/i.test(ua);
            if (isIosDevice) appOverlay.classList.add('is-device-ios');
            else if (isAndroidDevice) appOverlay.classList.add('is-device-android');
        }

        const openAppExperience = (e) => {
            if (e) e.preventDefault();
            if (!appOverlay) {
                goToHeroSlide(1);
                return;
            }
            // Close mobile nav drawer if it was open
            if (navMenu && navMenu.classList.contains('active')) {
                navMenu.classList.remove('active');
                if (toggleIcon) {
                    toggleIcon.classList.remove('fa-times');
                    toggleIcon.classList.add('fa-bars');
                }
            }

            appOverlay.classList.add('is-open');
            appOverlay.setAttribute('aria-hidden', 'false');
            appOverlay.scrollTop = 0;
            document.body.classList.add('app-view-open');

            navLinks.forEach(link => {
                const isGetApp = link.getAttribute('href') === '#download-app';
                link.classList.toggle('active', isGetApp);
            });

            if (window.AppPhoneShowcase) {
                window.AppPhoneShowcase.updateClocks();
                window.AppPhoneShowcase.restartFromBeginning();
            }
        };

        const closeAppExperience = () => {
            if (!appOverlay || !appOverlay.classList.contains('is-open')) return;
            appOverlay.classList.remove('is-open');
            appOverlay.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('app-view-open');
            if (window.location.hash === '#download-app') {
                history.replaceState(null, '', window.location.pathname + window.location.search);
            }
        };

        if (closeAppExpBtn) {
            closeAppExpBtn.addEventListener('click', closeAppExperience);
        }

        if (appOverlay) {
            appOverlay.addEventListener('click', (e) => {
                if (e.target === appOverlay) {
                    closeAppExperience();
                }
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && appOverlay && appOverlay.classList.contains('is-open')) {
                const hasDialogOpen = (iosInstallModal && iosInstallModal.open) ||
                    (androidInstallModal && androidInstallModal.open);
                if (!hasDialogOpen) {
                    closeAppExperience();
                }
            }
        });

        document.querySelectorAll('a[href="#download-app"]').forEach((link) => {
            link.addEventListener('click', openAppExperience);
        });

        if (window.location.hash === '#download-app') {
            openAppExperience();
        }

        window.addEventListener('hashchange', () => {
            if (window.location.hash === '#download-app') {
                openAppExperience();
            } else {
                closeAppExperience();
            }
        });

        startHeroAuto();
    }

    // Render offline app-download QR badges via bundled qrcode.min.js
    if (typeof window.qrcode === 'function') {
        document.querySelectorAll('[data-app-download-qr]').forEach((box) => {
            const url = box.getAttribute('data-app-download-qr');
            if (!url) return;
            try {
                const qr = window.qrcode(0, 'M');
                qr.addData(url);
                qr.make();
                box.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
            } catch (_) {}
        });
    }
});
