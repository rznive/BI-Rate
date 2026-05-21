const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');
const readline = require('readline');

const url = 'https://www.bi.go.id/id/statistik/indikator/bi-rate.aspx';

const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Connection': 'keep-alive',
};

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function askQuestion(query) {
    return new Promise(resolve => rl.question(query, resolve));
}

// Global state for ASP.NET form variables
let viewState = '';
let viewStateGenerator = '';
let eventValidation = '';

async function doFormPost(extraParams = {}) {
    const params = new URLSearchParams();
    params.append('__VIEWSTATE', viewState || '');
    if (viewStateGenerator) params.append('__VIEWSTATEGENERATOR', viewStateGenerator);
    params.append('__EVENTVALIDATION', eventValidation || '');
    
    for (const [key, value] of Object.entries(extraParams)) {
        params.append(key, value);
    }

    let response = await axios.post(url, params.toString(), {
        headers: {
            ...headers,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Origin': 'https://www.bi.go.id',
            'Referer': url
        },
        httpsAgent
    });

    let $ = cheerio.load(response.data);
    viewState = $('#__VIEWSTATE').val();
    viewStateGenerator = $('#__VIEWSTATEGENERATOR').val();
    eventValidation = $('#__EVENTVALIDATION').val();
    return $;
}

function extractData($) {
    const rows = [];
    $('#tableData tbody tr').each((i, el) => {
        const no = $(el).find('th').text().trim();
        const tanggal = $(el).find('td').eq(0).text().trim();
        const rate = $(el).find('td').eq(1).text().trim();
        const pranalNode = $(el).find('td').eq(2).find('a');
        const pranalText = pranalNode.text().trim();
        const pranalLink = pranalNode.attr('href');

        if (no && tanggal && rate) {
            rows.push({
                No: no,
                Tanggal: tanggal,
                'BI-Rate': rate,
                'Pranala Siaran Pers': pranalText ? `${pranalText} (https://www.bi.go.id${pranalLink})` : '-'
            });
        }
    });
    return rows;
}

function getPaginationLinks($) {
    let links = {};
    
    let activePage = $('.page-link--custom.active').text().trim();
    if (activePage) links[activePage] = 'ACTIVE';

    let dots = [];
    $('.pagination-list').each((i, el) => {
        const text = $(el).text().trim();
        const href = $(el).attr('href');
        if (href && href.includes("__doPostBack")) {
            const match = href.match(/__doPostBack\('(.*?)',''\)/);
            if (match) {
                if (text === '...') {
                    dots.push(match[1]);
                } else {
                    links[text] = match[1];
                }
            }
        }
    });

    if (dots.length === 1) {
        if (parseInt(activePage) > 5) {
            links['prevGroup'] = dots[0];
        } else {
            links['nextGroup'] = dots[0];
        }
    } else if (dots.length === 2) {
        links['prevGroup'] = dots[0];
        links['nextGroup'] = dots[1];
    }

    let nextBtnName = $('.next').attr('name');
    if (nextBtnName) links['nextBtn'] = nextBtnName;

    return { links, activePage };
}

async function startScraping() {
    try {
        console.log('Sedang mengambil informasi awal dari website...');
        // GET Request for page 1
        let response = await axios.get(url, { headers, httpsAgent });
        let $ = cheerio.load(response.data);
        viewState = $('#__VIEWSTATE').val();
        viewStateGenerator = $('#__VIEWSTATEGENERATOR').val();
        eventValidation = $('#__EVENTVALIDATION').val();
        
        console.log('Website menggunakan sistem paginasi yang panjang (bisa puluhan halaman).');
        let answer = await askQuestion('\nTampilkan halaman berapa? (Contoh ketik "1-10", atau "2" saja): ');
        
        let startPage = 1;
        let endPage = 1;
        
        if (answer.includes('-')) {
            let parts = answer.split('-');
            startPage = parseInt(parts[0].trim());
            endPage = parseInt(parts[1].trim());
        } else {
            startPage = parseInt(answer.trim());
            endPage = startPage;
        }
        
        if (isNaN(startPage) || isNaN(endPage) || startPage < 1 || startPage > endPage) {
            console.log('Input tidak valid. Aplikasi berhenti.');
            rl.close();
            return;
        }

        let modeAnswer = await askQuestion('\nPilih mode keluaran:\n1. Tampilkan tabel per halaman\n2. Gabungkan semua jadi 1 tabel di akhir\nPilih (1 atau 2): ');
        let isMergeMode = modeAnswer.trim() === '2';

        console.log(`\nMemulai proses pengambilan data untuk halaman ${startPage} sampai ${endPage}...\n`);

        let currentDoc = $;
        let allData = [];
        let totalToProcess = endPage - startPage + 1;
        
        for (let i = startPage; i <= endPage; i++) {
            let navResult = getPaginationLinks(currentDoc);
            let currLinks = navResult.links;
            let activePage = parseInt(navResult.activePage || '1');

            if (activePage > i) {
                // Jika bablas / perlu mundur jauh, kita reset ke halaman 1
                let resp = await axios.get(url, { headers, httpsAgent });
                currentDoc = cheerio.load(resp.data);
                viewState = currentDoc('#__VIEWSTATE').val();
                viewStateGenerator = currentDoc('#__VIEWSTATEGENERATOR').val();
                eventValidation = currentDoc('#__EVENTVALIDATION').val();
                
                navResult = getPaginationLinks(currentDoc);
                currLinks = navResult.links;
                activePage = parseInt(navResult.activePage || '1');
            }

            // Loop navigation until we reach page 'i'
            while (activePage < i) {
                let targetAttr = currLinks[String(i)];
                
                if (targetAttr && targetAttr !== 'ACTIVE') {
                    // Bisa lompat langsung ke angka tersebut
                    currentDoc = await doFormPost({
                        '__EVENTTARGET': targetAttr,
                        '__EVENTARGUMENT': ''
                    });
                } else if (currLinks['nextGroup']) {
                    // Klik tombol '...'
                    currentDoc = await doFormPost({
                        '__EVENTTARGET': currLinks['nextGroup'],
                        '__EVENTARGUMENT': ''
                    });
                } else if (currLinks['nextBtn']) {
                    // Klik tombol Next (image input button)
                    let nextParams = {};
                    nextParams[currLinks['nextBtn'] + '.x'] = '10';
                    nextParams[currLinks['nextBtn'] + '.y'] = '10';
                    currentDoc = await doFormPost(nextParams);
                } else {
                    console.log(`\nHalaman ${i} tidak bisa dicapai (mentok di halaman ${activePage}).`);
                    break;
                }
                
                navResult = getPaginationLinks(currentDoc);
                currLinks = navResult.links;
                activePage = parseInt(navResult.activePage || '1');
            }
            
            if (activePage === i) {
                let data = extractData(currentDoc);
                let currentProcess = i - startPage + 1;
                
                if (isMergeMode) {
                    process.stdout.write(`\r[Progress] Processing page ${currentProcess}/${totalToProcess} (Halaman ${i})...`);
                    allData.push(...data);
                } else {
                    console.log(`--- PAGE ${i} (${currentProcess}/${totalToProcess}) ---`);
                    console.table(data);
                }
            } else {
                console.log(`\nGagal mencapai halaman ${i}. Berhenti.`);
                break;
            }
        }
        
        if (isMergeMode && allData.length > 0) {
            console.log('\n\n--- HASIL GABUNGAN SELURUH DATA ---');
            console.table(allData);
            console.log(`\nTotal baris yang berhasil dikumpulkan: ${allData.length}`);
        }

    } catch (error) {
        console.error('\nError:', error.message);
    } finally {
        rl.close();
    }
}

startScraping();
