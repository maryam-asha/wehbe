# WEHBE AUTO SERVICES — HTML export

## بالعربية

- افتح **pages.html** لترى روابط كل الصفحات، أو افتح **index.html** مباشرة (الصفحة الرئيسية).
- تعمل الصفحات بالنقر المزدوج عليها من الجهاز، ولا تحتاج إلى خادم.
- على الهاتف، أو في نافذة أضيق من 760 بكسل، تظهر تصاميم الجوّال تلقائياً.
- **ar.html** هي الصفحة الرئيسية بالعربية، من اليمين إلى اليسار.
- الخطوط تأتي من Google Fonts، فتحتاج إلى اتصال بالإنترنت. من دونه تظهر خطوط النظام.
- الصور الموجودة مؤقتة للمراجعة فقط، وتُستبدل بصور WEHBE الحقيقية قبل الإطلاق.
- الأرقام والعناوين والأسعار بين أقواس مثل [NUMBER] نصوص مؤقتة.
- **اختيار البلد:** يتم من مكان واحد فقط، أعلى الصفحة (شريط الرأس، أو زر البلد في الجوّال). يحفظ الموقع الاختيار وينتقل معك بين الصفحات. عند اختيار لبنان لا تظهر أي بيانات لساحل العاج، والعكس صحيح. البلد الافتراضي لبنان، ويمكن فتح أي صفحة ببلد محدد هكذا: `index.html?country=ci`.
- الحجز الإلكتروني متاح فقط لورشة أبيدجان. عند اختيار لبنان تعرض صفحة الحجز فروع لبنان وطرق التواصل بدلاً من نموذج الحجز.

## English

- Open **pages.html** for links to every page, or **index.html** for the home page.
- Works straight from your computer (double-click); no server needed.
- On a phone, or any window narrower than 760px, the mobile designs load automatically.
- **ar.html** is the Arabic home page (right-to-left).
- Fonts load from Google Fonts (internet needed); without it, system fonts are used.
- Photos are stand-ins for review and must be replaced with WEHBE's own photography before launch.
- Text in brackets, like [NUMBER] or [Street address], is placeholder content.
- **Country:** chosen in one place only, the header at the top of every page (the country chip on mobile). The choice is remembered across pages. With Lebanon selected nothing about Côte d'Ivoire is shown, and vice versa. Lebanon is the default; open any page for a given country with `?country=lb` or `?country=ci`.
- Online booking exists only for the Abidjan workshop. With Lebanon selected, the booking page lists the Lebanon stores and ways to contact them instead.

### Files

| File | Page |
|---|---|
| index.html | Home |
| about.html | About us |
| products.html | Spare parts catalog |
| product.html | Product details |
| brands.html | Brands |
| services.html | Maintenance services |
| booking.html | Online booking (7 steps, Abidjan workshop) |
| locations.html | Our locations |
| news.html | News & offers |
| contact.html | Contact us |
| ar.html | Arabic home (RTL) |
| design-*.html | Logo & identity, design system, sitemap, journeys |
| assets/img | Photos |
| assets/js | Preact (MIT licence) and the small renderer that draws the pages |

### For developers

Each page carries its own design source: the templates and their logic are inside
the `WBDC.register(...)` calls at the bottom of the file. `assets/js/wbdc.js` renders
them with Preact. The markup is also prerendered into each file, so the content is
visible in the page source.

The country is a single site-wide value held by `wbdc.js`, stored in localStorage under
`wehbe.country`. Component scripts read it with `this.country()` and change it with
`this.setCountry('lb' | 'ci')`, and the whole page re-renders. Templates can use `{{ $lb }}`, `{{ $ci }}`,
`{{ $country }}` and `{{ $c.name }}`, `{{ $c.code }}`, `{{ $c.dial }}`, `{{ $c.wa }}`, `{{ $c.ar }}`,
for example `<sc-if value="{{ $lb }}">…</sc-if>`. The prerendered markup shows Lebanon, the default. This is a clickable prototype. Rebuild the production
site in the planned stack (Next.js, Laravel, Filament) from these pages.
