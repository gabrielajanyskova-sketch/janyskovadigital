# RustDesk: aktualizace verze a provoz serveru

Stránka `/podpora` nabízí ke stažení originální RustDesk pro Windows. Soubor stahuje funkce `functions/api/rustdesk-download.js` z oficiálního vydání na GitHubu, ověří jeho velikost a SHA-256 a pošle ho s názvem, ve kterém je nastavení serveru. Verze je záměrně pevná, aby se nikdy nestáhl neověřený soubor.

## Kdy aktualizovat

- Zhruba jednou za měsíc zkontrolujte [vydání RustDesku](https://github.com/rustdesk/rustdesk/releases).
- Nová verze s bezpečnostní opravou: aktualizujte co nejdřív.

## Jak aktualizovat

1. U nového vydání najděte soubor `rustdesk-<verze>-x86_64.exe` (Windows, 64 bitů).
2. Stáhněte ho a zjistěte velikost v bajtech a SHA-256 (Windows PowerShell: `Get-FileHash .\soubor.exe -Algorithm SHA256`, Linux: `sha256sum soubor.exe`). SHA-256 porovnejte s hodnotou u souboru na GitHubu (u assetů vydání je uvedená jako „digest“).
3. V `functions/api/rustdesk-download.js` změňte `VERSION`, `LENGTH` a `SHA256` (adresa souboru se z verze složí sama). Klíč mezipaměti obsahuje verzi i otisk, takže se po změně starý soubor z mezipaměti nepodá.
4. Na stránce `src/pages/podpora.html` změňte číslo verze v textu „Originální RustDesk …“.
5. `npm test`, nasadit a jednou soubor stáhnout přes `https://janyskovadigital.cz/api/rustdesk-download`. Musí přijít celý soubor, ne hláška „Stažení je dočasně nedostupné“.

Ověřený soubor se ukládá do mezipaměti Cloudflare, takže GitHub se nestahuje při každém kliknutí. Jedna IP adresa může stáhnout nejvýš 5× za 10 minut (pojistka v rámci jedné instance funkce; globální limit lze nastavit bindingem `DOWNLOAD_LIMITER` nebo pravidlem WAF). Pokud by stahování opakovaně selhávalo (výpadek GitHubu), ověřený soubor lze nahrát do Cloudflare R2 a funkci upravit, aby ho četla odtud.

## Server support.janyskovadigital.cz (Hetzner)

Zásady ochrany osobních údajů slibují, že technické záznamy serveru (ID zařízení, IP adresa, čas připojení) se uchovávají nejdéle **30 dní** a relace se nenahrávají. To musí platit i na serveru:

- logy `hbbs` a `hbbr` mazat nebo rotovat nejpozději po 30 dnech (např. `logrotate` nebo `journald` s `MaxRetentionSec=30day`),
- v klientovi RustDesk nezapínat automatické nahrávání relací,
- soukromý klíč serveru (`id_ed25519`) nikdy nedávat do repozitáře; na web patří jen veřejný klíč.
