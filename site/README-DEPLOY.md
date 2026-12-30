# XmIne — сайт для Netlify

Статичний лендінг із реальним файлом завантаження `/downloads/XmIne.exe` (110 МБ).

## Як опублікувати
1. Зайди на https://app.netlify.com/drop і перетягни теку `site/` цілком — сайт буде за кілька секунд за згенерованою адресою `https://<random>.netlify.app`.
2. У Netlify: **Site configuration → Domain management → Custom domains** → додай свій домен (наприклад `xmine.netlify.app` або власний `.ua`/`.com`).
3. Якщо змінив домен — онови `canonical`, `og:url`, `og:image`, `hreflang`, `sitemap.xml`, `robots.txt` і `downloadUrl` у JSON-LD в `index.html`.
4. **Google Search Console** → додай ресурс → перевір через HTML-файл/метатег → надішли `sitemap.xml` (`https://твій-домен/sitemap.xml`).
5. Для швидшого індексування: Google Search Console → «Запитати індексацію» для головної.

## Що включено
- SEO: `<title>`, meta description/keywords, OpenGraph, Twitter Card, JSON-LD `SoftwareApplication`, `canonical`, `hreflang="uk"`, `sitemap.xml`, `robots.txt`.
- Реальні скріншоти лаунчера в `assets/`, OG-картинка `assets/og.png`.
- `netlify.toml` із заголовками безпеки та `Content-Disposition: attachment` для `.exe`.
- Доступність: skip-link, focus-visible, семантичні секції, `<details>` для FAQ, `prefers-reduced-motion`, dialog lightbox із Escape.

## Пізніше (коли підключиш оплату)
У блоці «Підтримка автора» зараз **чесно немає форми оплати** — лише опис рівнів. Коли з'явиться Monobank Jar / DonatePay / webhook, заміни рядок-примітку на реальне посилання й додай список підтримувачів.
