# Audit webu — 10. prosince 2026

Rozsah: 60 sestavených stránek z `main` (57 indexovatelných, 3 záměrně noindex), serverové funkce, živé HTTP odpovědi na `janyskovadigital.cz` a Lighthouse nad čtyřmi klíčovými stránkami. Navazuje na [audit z 31. 10. 2026](audit-webu-2026-10-31.md), který nemohl ověřit produkci. Tentokrát produkce dostupná byla.

## Závěr

Web je technicky na velmi dobré úrovni: rychlý, přístupný, s kompletními metadaty, platnými strukturovanými daty a silnými bezpečnostními hlavičkami. Nejvýznamnější riziko není technické, ale obsahové: několik městských stránek je si textově velmi podobných. Druhý nález je nechráněné stahování RustDesku, které lze zneužít k vyčerpání limitů.

## Co je v pořádku (ověřeno)

| Oblast | Výsledek |
| --- | --- |
| Rychlost (Lighthouse, mobil) | Úvod 97, Tvorba webu 98, článek 99, Nový Jičín 98. LCP 2,0–2,3 s, CLS 0–0,005, TBT 0–110 ms. Měřeno bez Turnstile a Cloudflare Analytics, které proxy blokovala. |
| Přístupnost, best practices, SEO (Lighthouse) | 100 / 100 / 100 na všech čtyřech stránkách. |
| Metadata | Každá stránka má title, description, jeden H1, canonical. Description 70–160 znaků všude. Obrázky mají alt. |
| Odkazy | Žádný rozbitý interní odkaz na 60 stránkách. |
| Strukturovaná data | Veškeré JSON-LD je syntakticky platné, všechny odkazy na `@id` se dají dohledat. Typy: LocalBusiness + ProfessionalService, Person, WebSite, WebPage, BlogPosting, FAQPage (jen s viditelnými otázkami), Service, OfferCatalog, BreadcrumbList. Žádné samoúčelné AggregateRating. |
| HTTP a přesměrování | HTTP → HTTPS 301, `.html` → čistá URL 308 s `X-Robots-Tag: noindex` jen na `.html` variantě, čisté URL bez noindex. Skutečná 404. Ověřen bod 1 z minulého auditu. |
| Bezpečnostní hlavičky | HSTS s preload, přísná CSP bez `unsafe-inline`, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP. Platný `security.txt` do 2027. |
| Kontaktní formulář | Serverové ověření Turnstile (akce i hostname), limit velikosti těla, rate limit, honeypot, escapování v e-mailu, odstranění CR/LF z předmětu, timeouty. |
| Závislosti a tajemství | `npm audit`: 0 známých zranitelností. V repozitáři nejsou API klíče ani soukromé klíče. |
| AI a GEO | `robots.txt` povoluje vyhledávače i AI crawlery, `llms.txt` je aktuální a pravdivý, autorka a datum u článků, FAQ v HTML. |

## Nálezy

| Priorita | Nález | Doporučení |
| --- | --- | --- |
| Vysoká | **Městské stránky jsou si příliš podobné.** 12 stránek, průměrná podobnost textu 59 % (5-gramy), Bílovec a Odry 89 %. Unikátní text: Bílovec a Odry 6 %, Příbor 12 %, Rožnov 13 %, Ostrava 14 %; nejvíc Nový Jičín 34 %. Google řadí množství téměř stejných lokálních stránek mezi „doorway pages“ v pravidlech proti spamu. | Nejslabší stránky buď doplnit o skutečně místní obsah (reference z města, konkrétní zkušenost, místní podmínky), nebo sloučit do jedné stránky „Kde působím“ s přesměrováním. Nepřidávat další města stejnou šablonou. |
| Vysoká | **Stahování RustDesku není chráněné limitem.** Každé zavolání `/api/rustdesk-download` stáhne 26 MB z GitHubu a spočítá otisk. Kdokoli ho může volat opakovaně: zatěžuje to funkci a ubírá z denního limitu požadavků Functions, o který se dělí i kontaktní formulář. | Ověřený soubor ukládat do Cloudflare Cache API (nebo R2) a podávat z mezipaměti; přidat `rateLimited` jako u kontaktu. |
| Střední | **Facebook je odkázán sdílecím odkazem** (`facebook.com/share/…?mibextid=…`) ve schématu `sameAs`, v patičce i v kontaktu. Pro propojení identity firmy je potřeba trvalá adresa profilu. | Nahradit adresou stránky ve tvaru `https://www.facebook.com/<jmeno-stranky>`. |
| Střední | **`llms.txt` neobsahuje stránku Vzdálená podpora.** | Doplnit do seznamu stránek. |
| Nízká | Dva titulky mají přes 60 znaků (Barter 61, článek o SEO a schématu 62). Google je může zkrátit. | Zkrátit. |
| Nízká | Autor článků v BlogPosting odkazuje na `/#o-mne`, přitom existuje samostatná stránka `/o-mne`. | Odkazovat na `/o-mne`, je to silnější signál autorství. |
| Nízká | `robots.txt` používá zastaralý token `anthropic-ai`. Pravidlo `User-agent: *` už vše povoluje, takže to nic nerozbíjí. | Lze odstranit nebo nahradit aktuálními tokeny. |
| Nízká | HTML odpovědi mají `Access-Control-Allow-Origin: *` (výchozí chování Cloudflare Pages). U veřejného statického obsahu to neškodí. | Volitelně odebrat v `_headers`. |

## Co tento audit neověřil

- Přesměrování `www.janyskovadigital.cz` (doména nebyla v povolené síti prostředí).
- Funkčnost externích odkazů.
- Data ze Search Console a terénní Core Web Vitals (Lighthouse je laboratorní měření).
- Skutečný průchod Turnstile a doručení e-mailu.
- Ochranu testeru proti SSRF na produkci; lokální penetrační testy zůstávají v platnosti.
