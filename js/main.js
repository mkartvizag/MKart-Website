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

    // 8. iOS App Install Modal
    const iosInstallModal = document.getElementById('iosInstallModal');
    const openIosInstallBtn = document.getElementById('openIosInstallBtn');
    const closeIosModalBtn = document.getElementById('closeIosModalBtn');
    const copyIosUrlBtn = document.getElementById('copyIosUrlBtn');
    const iosBrowserStatus = document.getElementById('iosBrowserStatus');

    if (iosInstallModal && openIosInstallBtn) {
        openIosInstallBtn.addEventListener('click', () => {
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
        });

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
});
