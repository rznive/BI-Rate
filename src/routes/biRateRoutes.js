const express = require('express');
const { getBIRate } = require('../controllers/biRateController');

const router = express.Router();

router.get('/', getBIRate);

module.exports = router;
