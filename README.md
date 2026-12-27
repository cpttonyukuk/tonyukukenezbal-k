# Enez Balık Tutma Oyunu

Edirne'nin Enez ilçesindeki gerçek konumlarda geçen, tarayıcıda oynanan basit bir balık tutma oyunu.

## Özellikler

- Hesap gerektirmeden, doğrudan tarayıcıda oynanır.
- Dört konum, her biri bir bölüm: Enez Limanı, Meriç Deltası, Enez Altınkum Sahili, Enez Yarlar.
- Bir konumdaki bütün balıklar tutulunca sıradaki konumun kilidi açılır.
- Harita, OpenStreetMap ve yükseklik (DEM) verisinden önceden işlenmiş 3 boyutlu bir alandır.
- Zamanlama tabanlı avlanma: olta atılır, "balık vurdu" uyarısı gelince doğru anda tepki verilir.
- Masaüstü (fare/klavye) ve telefon (dokunmatik) desteklenir.
- Eğitici içerik: balık türleri, beslenme alışkanlıkları ve avlanma yasakları.

## Teknoloji

- Three.js (JavaScript), statik dosyalar.
- Yayın: GitHub Pages.

## Klasör yapısı

```
index.html          Oyunun giriş sayfası
src/main.js         Oyun döngüsü ve sahne (iskelet)
data/locations.json Konumlar ve koordinatlar
data/fish.json      Balık kütüphanesi: tür, yem, olta
```

## Yerel çalıştırma

Statik bir sunucu yeterli, örneğin:

```
python3 -m http.server 8000
```

Sonra tarayıcıda `http://localhost:8000` adresini aç.

## Açık konular

- Harita detayları ve veri işleme adımları.
- Konum koordinatlarının doğrulanması.
- Avlanma yasakları ve dönemlerinin resmî kaynaklardan doğrulanması.
