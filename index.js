const express = require('express');
const cors = require('cors');
const biRateRoutes = require('./src/routes/biRateRoutes');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use('/api/bi-rate', biRateRoutes);

app.get('/', (req, res) => {
    res.json({ message: 'BI-Rate Scraper API is running' });
});

if (process.env.NODE_ENV !== 'production') {
    app.listen(port, () => {
        console.log(`Server running on port ${port}`);
    });
}

module.exports = app;
