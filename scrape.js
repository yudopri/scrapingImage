const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function downloadImage(url, filepath) {
    const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream',
        timeout: 10000
    });
    return new Promise((resolve, reject) => {
        response.data.pipe(fs.createWriteStream(filepath))
            .on('error', reject)
            .once('close', () => resolve(filepath));
    });
}

(async () => {
    const keyword = process.argv[2];
    if (!keyword) {
        console.error('Harap masukkan keyword. Contoh: node scrape.js "tempe"');
        process.exit(1);
    }

    const folderName = keyword.toLowerCase().replace(/\s+/g, '_');
    const downloadPath = path.join(__dirname, 'dataset', folderName);

    if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
    }

    // KONFIGURASI VISUAL
    const browser = await puppeteer.launch({ 
        headless: false, // ANDA BISA MELIHAT PROSESNYA
        slowMo: 100,     // Diperlambat agar terlihat gerakannya
        args: ['--no-sandbox']
    });
    
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 800 });
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36');

        console.log(`🚀 Mencari gambar: "${keyword}"...`);
        await page.goto(`https://www.google.com/search?q=${encodeURIComponent(keyword)}&tbm=isch`, {
            waitUntil: 'networkidle2'
        });

        // --- TUNGGU MANUAL UNTUK CAPTCHA ---
        console.log('\n⚠️  PERHATIAN: Silakan cek jendela browser yang terbuka.');
        console.log('⚠️  Selesaikan CAPTCHA atau Cookie secara manual jika muncul di layar.');
        console.log('⏳ Menunggu 20 detik sebelum melanjutkan proses scraping secara otomatis...\n');
        
        await delay(20000); // Memberikan waktu 20 detik kepada user

        // --- BYPASS COOKIE CONSENT (OTOMATIS SEBAGAI BACKUP) ---
        console.log('🛡️ Memeriksa proteksi cookie...');
        await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const target = buttons.find(b => 
                b.innerText.includes('Accept all') || 
                b.innerText.includes('I agree') || 
                b.innerText.includes('Saya setuju') ||
                b.innerText.includes('Agree')
            );
            if (target) target.click();
        });
        await delay(30000);

        // --- AUTO SCROLL ---
        console.log('📜 Scrolling lebih dalam untuk memuat lebih banyak gambar...');
        await page.evaluate(async () => {
            for (let i = 0; i < 15; i++) { // Ditambah menjadi 15 kali scroll
                window.scrollBy(0, window.innerHeight);
                await new Promise(r => setTimeout(r, 800));
            }
        });

        // --- EKSTRAKSI URL ---
        const imageUrls = await page.evaluate(() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            return imgs
                .map(img => img.src || img.dataset.src || img.getAttribute('data-iurl'))
                .filter(src => src && src.startsWith('http') && !src.includes('googlelogo'));
        });

        console.log(`📸 Terdeteksi ${imageUrls.length} gambar. Memulai download...`);

        // --- PROSES DOWNLOAD DENGAN JEDA ---
        const limit = 100; // Tingkatkan limit download hingga 100 gambar
        for (let i = 0; i < Math.min(imageUrls.length, limit); i++) {
            const filePath = path.join(downloadPath, `image_${i + 1}.jpg`);
            try {
                await delay(1000 + Math.random() * 1000); // Jeda acak 1-2 detik
                await downloadImage(imageUrls[i], filePath);
                console.log(`✅ Berhasil: image_${i + 1}.jpg`);
            } catch (err) {
                console.log(`❌ Gagal download image_${i + 1}`);
            }
        }

        console.log(`\n✨ Selesai! Cek folder: ${downloadPath}`);

    } catch (error) {
        console.error('Terjadi kesalahan:', error.message);
    } finally {
        console.log('\n☕ Proses selesai. Browser tidak ditutup otomatis.');
        // await browser.close();
    }
})();
