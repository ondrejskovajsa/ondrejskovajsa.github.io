# ondrejskovajsa.cz

Osobní web Ondřeje Skovajsy – vývojáře.

- `index.html` – stránka
- `css/style.css` – vzhled
- `js/main.js` – animace sekcí, 3D náklon karet, kopírování e-mailu, zvuky při najetí a kliknutí
- `js/intro.js` – úvodní animace s logem
- `js/zvuk.js` – všechny zvuky webu; skládají se v prohlížeči přes Web Audio, žádné nahrávky
- `favicon.svg` a logo v `index.html` (`#logo-s`) – vektorizované logo
- 3D klávesy (Three.js) jsou přímo v `index.html`, aby stránka šla otevřít i z disku
- `projekty/forno/` – ukázkový web pizzerie
- `CNAME` – vlastní doména pro GitHub Pages

## Spuštění

Stačí otevřít `index.html` v prohlížeči. Nic se neinstaluje, knihovny se načítají z CDN.

## Zveřejnění přes GitHub Pages

1. Nahraj obsah složky do repozitáře na GitHubu.
2. Settings → Pages → Deploy from a branch → `main` / root.
3. U registrátora domény nastav DNS záznamy pro GitHub Pages (A záznamy na 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 a CNAME `www` na `ondrejskovajsa.github.io`).
4. V Settings → Pages zapni „Enforce HTTPS“.
