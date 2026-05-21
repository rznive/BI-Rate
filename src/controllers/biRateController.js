const BIRateService = require('../services/biRateService');

const getBIRate = async (req, res) => {
    try {
        const startPage = parseInt(req.query.startPage) || 1;
        const endPage = parseInt(req.query.endPage) || startPage;

        if (startPage < 1 || endPage < startPage) {
            return res.status(400).json({ error: 'Invalid page range' });
        }

        const service = new BIRateService();
        const data = await service.scrape(startPage, endPage);

        res.status(200).json({
            success: true,
            total: data.length,
            startPage,
            endPage,
            data
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

module.exports = {
    getBIRate
};
