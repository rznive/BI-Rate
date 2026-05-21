const axios = require('axios');
const cheerio = require('cheerio');
const https = require('https');

const url = 'https://www.bi.go.id/id/statistik/indikator/bi-rate.aspx';

const httpsAgent = new https.Agent({
    rejectUnauthorized: false
});

const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Connection': 'keep-alive',
};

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
                no,
                tanggal,
                rate,
                pranala: pranalText ? `${pranalText} (https://www.bi.go.id${pranalLink})` : '-'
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

class BIRateService {
    constructor() {
        this.viewState = '';
        this.viewStateGenerator = '';
        this.eventValidation = '';
    }

    async doFormPost(extraParams = {}) {
        const params = new URLSearchParams();
        params.append('__VIEWSTATE', this.viewState || '');
        if (this.viewStateGenerator) params.append('__VIEWSTATEGENERATOR', this.viewStateGenerator);
        params.append('__EVENTVALIDATION', this.eventValidation || '');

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
        this.viewState = $('#__VIEWSTATE').val();
        this.viewStateGenerator = $('#__VIEWSTATEGENERATOR').val();
        this.eventValidation = $('#__EVENTVALIDATION').val();
        return $;
    }

    async scrape(startPage = 1, endPage = 1) {
        let allData = [];

        let response = await axios.get(url, { headers, httpsAgent });
        let currentDoc = cheerio.load(response.data);
        this.viewState = currentDoc('#__VIEWSTATE').val();
        this.viewStateGenerator = currentDoc('#__VIEWSTATEGENERATOR').val();
        this.eventValidation = currentDoc('#__EVENTVALIDATION').val();

        for (let i = startPage; i <= endPage; i++) {
            let navResult = getPaginationLinks(currentDoc);
            let currLinks = navResult.links;
            let activePage = parseInt(navResult.activePage || '1');

            if (activePage > i) {
                let resp = await axios.get(url, { headers, httpsAgent });
                currentDoc = cheerio.load(resp.data);
                this.viewState = currentDoc('#__VIEWSTATE').val();
                this.viewStateGenerator = currentDoc('#__VIEWSTATEGENERATOR').val();
                this.eventValidation = currentDoc('#__EVENTVALIDATION').val();

                navResult = getPaginationLinks(currentDoc);
                currLinks = navResult.links;
                activePage = parseInt(navResult.activePage || '1');
            }

            while (activePage < i) {
                let targetAttr = currLinks[String(i)];

                if (targetAttr && targetAttr !== 'ACTIVE') {
                    currentDoc = await this.doFormPost({
                        '__EVENTTARGET': targetAttr,
                        '__EVENTARGUMENT': ''
                    });
                } else if (currLinks['nextGroup']) {
                    currentDoc = await this.doFormPost({
                        '__EVENTTARGET': currLinks['nextGroup'],
                        '__EVENTARGUMENT': ''
                    });
                } else if (currLinks['nextBtn']) {
                    let nextParams = {};
                    nextParams[currLinks['nextBtn'] + '.x'] = '10';
                    nextParams[currLinks['nextBtn'] + '.y'] = '10';
                    currentDoc = await this.doFormPost(nextParams);
                } else {
                    throw new Error(`Page ${i} is unreachable`);
                }

                navResult = getPaginationLinks(currentDoc);
                currLinks = navResult.links;
                activePage = parseInt(navResult.activePage || '1');
            }

            if (activePage === i) {
                let data = extractData(currentDoc);
                allData.push(...data);
            } else {
                throw new Error(`Failed to reach page ${i}`);
            }
        }

        return allData;
    }
}

module.exports = BIRateService;
