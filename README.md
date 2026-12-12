# Riga Airport — lidostas aplikācija

Mācību projekts: HTML, CSS, JavaScript, Node.js (Vercel Functions), Neon PostgreSQL. Nav Next.js, jo sākotnējais `klasesdarbs` ir parasts HTML/CSS projekts. Visas darbības var veikt GitHub Codespaces, Neon un Vercel pārlūkprogrammā.

## 1. Datubāze
1. Vercel projektā `klasesdarbs` jau jābūt Neon integrācijai un `DATABASE_URL` (Production un Preview).
2. Atver Neon Console → SQL Editor. Pārliecinies, ka izvēlēta tā pati datubāze un atzars, kam pieslēgts Vercel.
3. Iekopē visu `database.sql`, spied Run. Skripts izveido visas 6 tabulas vai papildina iepriekšējās tabulas. Datus nedzēš; ja vecajā tabulā jau ir neatbilstoši dati (piem., e-pasta dublikāti, kas atšķiras tikai ar lielajiem burtiem), SQL var apstāties. Tādā gadījumā pārbaudi kļūdu un neizdzēs datus bez vajadzības.
4. Izpildi `seed.sql`. Tas pievieno demonstrācijas lidmašīnas, reisus, grafiku un cenas 7–8 dienas nākotnē. Atkārtoti citā dienā var izveidoties jauni demonstrācijas grafiki. Pievieno arī demonstrācijas pasažieri bez paroles un vienu biļeti (1A). Savu autorizējamo lietotāju un biļeti izveido caur aplikāciju.

## 2. GitHub Codespaces
1. Lejupielādē un atarhivē ZIP failu. Atver savu `klasesdarbs` repozitoriju → Code → Codespaces.
2. Ievieto ZIP saturu repozitorija saknē (nevis papildu mapē). Saglabā esošo `.git` mapi. Ja augšupielāde ar mapēm nav ērta, augšupielādē ZIP Codespaces Explorer saknē un izpildi `unzip -o lidostas-aplikacija.zip`; pēc tam izdzēs ZIP no repozitorija.
3. Ja saknē vēl ir vecie `index.html` un `style.css`, tie vairs nav vajadzīgi: jaunie atrodas `public/`. Vari vecos izdzēst pēc pārbaudes. Ja iepriekš izveidoji citu `api/users.mjs` vai līdzīgas testa API funkcijas, izdzēs tās, ja vairs neizmanto; šis projekts izmanto vienīgi `api/airport.mjs`.
4. Terminālī (projekta saknē):

```bash
npm install
npm run check
npm test
```

5. Pirms `git push` izpildi `git status` un pārliecinies, ka netiek iekļauti `.env` faili vai paroles.

## 3. Vercel
Vercel → klasesdarbs → Settings → Environment Variables → Add Environment Variable.

- `DATABASE_URL`: jau pievienots no Neon. Nekopē uz publiskiem failiem.
- `AUTH_SECRET`: jauns, nejaušs vismaz 32 rakstzīmju noslēpums. To vari ģenerēt Codespaces terminālī: `openssl rand -hex 32`. Ievieto rezultātu Vercel, nevis GitHub. Atzīmē Production un Preview. Ja izmanto lokālo izstrādi, pievieno arī Development nepieciešamos mainīgos. Mainot secret, vecās sesijas kļūst nederīgas.

Pārbaudi projekta Build and Deployment iestatījumus: Framework Preset = Other, Root Directory = `./`, Output Directory = `public`, Build Command = tukšs (nav nepieciešams), Install Command = noklusējuma. `vercel.json` jau norāda statisko `public` direktoriju un bez būvēšanas komandas. Node.js versija: 22.x.

Pēc tam Codespaces terminālī:

```bash
git add .
git commit -m "Airport booking application"
git push
```

Vercel → Deployments: jaunajam deployment jābūt Ready. Ja mainīgie pievienoti pēc deployment, veic Redeploy. Atver Visit saiti. API pārbaude: `https://TAVA-ADRESE.vercel.app/api/airport?action=flights` (aizstāj domēnu ar savu). Jāparādās JSON masīvam.

## 4. Lietotājs un administrators
Atver aplikāciju Vercel saitē, spied Pieslēgties → Izveidot kontu. Izmanto savu mācību e-pastu un unikālu vismaz 8 rakstzīmju paroli. Parole datubāzē tiek glabāta hešotā formā (scrypt). Iepriekšējo testa lietotāju rindas bez paroles nav autentificējamas — reģistrē jaunu e-pastu.

Administratora piešķiršana: Neon SQL Editor izpildi (aizstāj e-pastu ar savu tikko reģistrēto):

```sql
UPDATE users SET role = 'admin'
WHERE lower(email) = lower('tavs.epasts@example.com')
AND password_hash IS NOT NULL;
```

Atjauno lapu. Parādīsies Administratora panelis. Tajā var pievienot, labot, dzēst un skatīt visas 6 tabulas, ievadot saistīto ierakstu ID. Saistītu rindu dzēšana tiek bloķēta ar ārējām atslēgām. Lietotājam pašam nevar noņemt savu administratora lomu. Sēdvietu un biļetes cenu var mainīt tikai pieejamam reisam; reisa maiņai jāizveido jauna biļete. Testē ar atsevišķu parastā lietotāja kontu, lai pārliecinātos, ka admin panelis nav pieejams.

## 5. Rezervācijas tests
1. Meklē RIX → LHR vai atstāj laukus tukšus.
2. Pieslēdzies un izvēlies reisu, Economy/Business un sēdvietu `12A`.
3. Pārbaudi, ka Manas biļetes rāda jauno ierakstu. Mēģini rezervēt to pašu sēdvietu tajā pašā reisā — jābūt kļūdai.
4. Atcel rezervāciju pirms izlidošanas; pārbaudi, ka ieraksts vairs nav redzams.
5. Admin panelī pievieno lidmašīnu un reisu, grafiku ar nākotnes datumu, cenu. Pārbaudi, ka lidojums parādās publiskajā sarakstā.
6. Neon SQL Editor pārbaudi `SELECT * FROM tickets;` un `SELECT id,name,email,role FROM users;`.

## 6. Pārbaudes
`npm run check` — JavaScript sintakse. `npm test` — 5 automatizēti drošības/validācijas vienību testi. Pārlūka saskarne pārbaudīta Chromium ar simulētu API: meklēšana, reģistrācijas forma, admin paneļa attēlošana, rezervācija, atcelšana, izrakstīšanās, mobilais platums. Reālā Neon/Vercel integrācija jātestē savā kontā; Python HTTP serveris neizpilda backend API. Frontend un API ir viena domēna ietvaros. Ja gribi lokālu API testu Codespaces, izmanto Vercel CLI ar Development mainīgajiem un HTTPS; sesijas cookie ir Secure, tāpēc vienkāršā HTTP priekšskatījumā autorizācija var nedarboties. Vienkāršāk testēt publicētajā Vercel lapā.

## 7. Datu modelis un ierobežojumi
`users → tickets`, `flights → flight_schedules`, `aircraft → flight_schedules`, `flight_schedules → prices/tickets`, `prices → tickets`. Biļete saglabā rezervācijas brīža cenu, pārbauda cenu atbilstību reisam un unikālu sēdvietu. Rezervāciju ievietošanas laikā grafika rinda tiek bloķēta, lai kontrolētu ietilpību. Izlidošanas un ielidošanas laiks tiek rādīts Rīgas laika joslā; administratora ievades laukos datums tiek interpretēts pārlūka ierīces vietējā laika joslā.

Šī ir mācību, nevis ražošanas sistēma: nav maksājumu, e-pasta verifikācijas, paroles atjaunošanas, pieteikšanās mēģinājumu ierobežošanas, auditācijas, reālas lidmašīnas sēdvietu kartes vai biļešu vēstures pēc dzēšanas. Sesija ir parakstīts HttpOnly/Secure/SameSite cookie uz 8 stundām, izrakstīšanās dzēš pārlūka cookie (nav servera sesiju atsaukšanas). Admin kapacitātes izmaiņas netiek pilnībā serializētas ar vienlaicīgām rezervācijām. Nav piemērots īstai aviobiļešu pārdošanai vai sensitīviem datiem bez papildu drošības un testēšanas.
