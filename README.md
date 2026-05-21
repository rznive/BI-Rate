# BI-Rate Scraper API

### `GET /api/bi-rate`
Mengambil data BI-Rate. Anda dapat menentukan jangkauan halaman yang ingin diambil melalui parameter *query string*.

**Parameter (Opsional):**
- `startPage` (number) - Halaman awal mulai (default: `1`)
- `endPage` (number) - Halaman terakhir (default: sesuai nilai `startPage`)

**Contoh Request:**
```text
GET http://localhost:3000/api/bi-rate?startPage=1&endPage=3
GET http://localhost:3000/api/bi-rate?startPage=2
```

**Contoh Response:**
```json
{
  "success": true,
  "total": 30,
  "startPage": 1,
  "endPage": 3,
  "data": [
    {
      "no": "1",
      "tanggal": "20 Mei 2026",
      "rate": "5.25 %",
      "pranala": "Lihat (https://www.bi.go.id/id/...)"
    },
    ...
  ]
}
```