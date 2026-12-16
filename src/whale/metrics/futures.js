/**
 * Futures Analyzer
 * Monitors open interest changes and funding rates
 * Maximum score: 15 points
 */

export class FuturesAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Analyze futures metrics (open interest, funding rate)
   * @returns {Object} {detected, score, openInterest, fundingRate}
   */
  async analyze(exchange, symbol) {
    try {
      const futuresMetrics = await exchange.getFuturesMetrics(symbol);

      // Not all tokens have futures
      if (!futuresMetrics) {
        return {
          detected: false,
          score: 0,
          available: false,
          reason: 'No futures market'
        };
      }

      // Get historical open interest if available
      const oiHistory = await exchange.getOpenInterestHistory?.(symbol, 30);

      let oiChange = null;
      let oiChangePercent = null;

      if (oiHistory && oiHistory.length >= 2) {
        // Compare current OI to 30 intervals ago (2.5 hours for 5m intervals)
        const latestOI = oiHistory[oiHistory.length - 1].openInterestValue;
        const oldestOI = oiHistory[0].openInterestValue;

        if (oldestOI > 0) {
          oiChange = latestOI - oldestOI;
          oiChangePercent = (oiChange / oldestOI) * 100;
        }
      }

      const fundingRate = futuresMetrics.fundingRate;
      const fundingRatePercent = fundingRate * 100;

      // Check thresholds
      const oiThreshold = this.config.thresholds.oiChangePercent;
      const fundingThreshold = this.config.thresholds.fundingRateExtreme;

      const hasOIChange = oiChangePercent !== null && Math.abs(oiChangePercent) >= oiThreshold;
      const hasExtremeFunding = Math.abs(fundingRate) >= fundingThreshold;

      const detected = hasOIChange || hasExtremeFunding;

      // Calculate score
      let score = 0;

      // Score from OI change (0-10 points)
      if (oiChangePercent !== null) {
        const absChange = Math.abs(oiChangePercent);
        
        if (absChange >= 50) {
          score += 10;
        } else if (absChange >= 40) {
          score += 8;
        } else if (absChange >= 30) {
          score += 6;
        } else if (absChange >= 20) {
          score += 4;
        }
      }

      // Score from funding rate (0-5 points)
      const absFunding = Math.abs(fundingRate);
      
      if (absFunding >= 0.003) { // 0.3%+
        score += 5;
      } else if (absFunding >= 0.002) { // 0.2%+
        score += 4;
      } else if (absFunding >= 0.001) { // 0.1%+
        score += 3;
      }

      score = Math.min(15, score); // Cap at 15

      return {
        detected,
        score,
        available: true,
        openInterest: futuresMetrics.openInterest,
        openInterestValue: futuresMetrics.openInterestValue,
        oiChange,
        oiChangePercent,
        fundingRate,
        fundingRatePercent,
        markPrice: futuresMetrics.markPrice,
        nextFundingTime: futuresMetrics.nextFundingTime,
        summary: this.generateSummary(oiChangePercent, fundingRatePercent)
      };
    } catch (error) {
      console.error('Futures analysis error:', error.message);
      return {
        detected: false,
        score: 0,
        available: false,
        error: error.message
      };
    }
  }

  /**
   * Generate human-readable summary
   */
  generateSummary(oiChangePercent, fundingRatePercent) {
    const parts = [];

    if (oiChangePercent !== null && Math.abs(oiChangePercent) >= 20) {
      const direction = oiChangePercent > 0 ? 'up' : 'down';
      parts.push(`OI ${direction} ${Math.abs(oiChangePercent).toFixed(1)}%`);
    }

    if (Math.abs(fundingRatePercent) >= 0.1) {
      const sentiment = fundingRatePercent > 0 ? 'bullish' : 'bearish';
      parts.push(`${sentiment} funding ${Math.abs(fundingRatePercent).toFixed(2)}%`);
    }

    return parts.length > 0 ? parts.join(', ') : 'Normal futures metrics';
  }
}
