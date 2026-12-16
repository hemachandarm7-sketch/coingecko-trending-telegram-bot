/**
 * Whale Scoring System
 * Combines all metric scores into final 0-100 score
 * 
 * Score breakdown:
 * - Volume: 25 points (15 spike + 10 acceleration)
 * - Pressure: 20 points
 * - Order Book: 20 points
 * - Large Trades: 20 points
 * - Futures: 15 points
 * Total: 100 points
 */

export class WhaleScorer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Calculate composite whale score
   * @param {Object} metrics - All metric analysis results
   * @returns {Object} Score breakdown and decision
   */
  calculateScore(metrics) {
    const scores = {
      volume: metrics.volume?.score || 0,
      pressure: metrics.pressure?.score || 0,
      orderbook: metrics.orderbook?.score || 0,
      trades: metrics.trades?.score || 0,
      futures: metrics.futures?.score || 0
    };

    const total = Object.values(scores).reduce((sum, s) => sum + s, 0);
    const grade = this.getGrade(total);
    
    const minScore = this.config.thresholds.minAlertScore;
    const criticalScore = this.config.thresholds.criticalScore;

    const shouldAlert = total >= minScore;
    const isCritical = total >= criticalScore;

    // Calculate confidence level
    const confidence = this.calculateConfidence(metrics, scores);

    return {
      total,
      breakdown: scores,
      grade,
      shouldAlert,
      isCritical,
      confidence,
      details: this.generateScoreDetails(metrics, scores)
    };
  }

  /**
   * Calculate confidence level based on number of signals
   */
  calculateConfidence(metrics, scores) {
    // Count how many metrics detected something
    const activeMetrics = Object.values(scores).filter(s => s > 0).length;
    
    // Check for strong individual signals
    const hasStrongSignal = Object.values(scores).some(s => s >= 15);
    
    // Multiple weak signals can be low confidence
    // Multiple strong signals = high confidence
    
    if (activeMetrics >= 4) {
      return 'HIGH'; // 4+ metrics agree
    } else if (activeMetrics >= 3 && hasStrongSignal) {
      return 'HIGH'; // 3 metrics with at least one strong
    } else if (activeMetrics >= 3) {
      return 'MEDIUM'; // 3 metrics but all weak
    } else if (activeMetrics >= 2 && hasStrongSignal) {
      return 'MEDIUM'; // 2 metrics with strong signal
    } else if (activeMetrics >= 2) {
      return 'LOW'; // 2 weak metrics
    } else if (hasStrongSignal) {
      return 'LOW'; // 1 strong metric
    } else {
      return 'VERY_LOW'; // 1 weak metric
    }
  }

  /**
   * Get letter grade
   */
  getGrade(score) {
    if (score >= 90) return 'S';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B';
    if (score >= 60) return 'C';
    if (score >= 50) return 'D';
    return 'F';
  }

  /**
   * Generate detailed score breakdown
   */
  generateScoreDetails(metrics, scores) {
    const details = [];

    // Volume details
    if (scores.volume > 0) {
      const v = metrics.volume;
      const parts = [];
      
      if (v.spike?.detected) {
        parts.push(`${v.spike.ratio.toFixed(1)}x spike`);
      }
      if (v.acceleration?.detected) {
        parts.push(`${v.acceleration.accelerationFactor.toFixed(1)}x acceleration`);
      }
      
      details.push({
        metric: 'Volume',
        score: scores.volume,
        max: 25,
        description: parts.join(', ')
      });
    }

    // Pressure details
    if (scores.pressure > 0) {
      const p = metrics.pressure;
      const pct = (p.dominantPressure * 100).toFixed(1);
      
      details.push({
        metric: 'Pressure',
        score: scores.pressure,
        max: 20,
        description: `${p.direction} ${pct}%`
      });
    }

    // Order book details
    if (scores.orderbook > 0) {
      const ob = metrics.orderbook;
      const parts = [];
      
      if (ob.imbalance >= 0.2) {
        parts.push(`${(ob.imbalance * 100).toFixed(0)}% imbalance`);
      }
      if (ob.totalLargeOrders > 0) {
        parts.push(`${ob.totalLargeOrders} walls`);
      }
      
      details.push({
        metric: 'Order Book',
        score: scores.orderbook,
        max: 20,
        description: parts.join(', ')
      });
    }

    // Large trades details
    if (scores.trades > 0) {
      const t = metrics.trades;
      const volumeM = (t.totalWhaleVolume / 1e6).toFixed(2);
      
      details.push({
        metric: 'Whale Trades',
        score: scores.trades,
        max: 20,
        description: `${t.whaleTradeCount} trades ($${volumeM}M)`
      });
    }

    // Futures details
    if (scores.futures > 0 && metrics.futures?.available) {
      const f = metrics.futures;
      const parts = [];
      
      if (f.oiChangePercent !== null) {
        parts.push(`OI ${f.oiChangePercent > 0 ? '+' : ''}${f.oiChangePercent.toFixed(1)}%`);
      }
      if (Math.abs(f.fundingRatePercent) >= 0.1) {
        parts.push(`FR ${f.fundingRatePercent.toFixed(2)}%`);
      }
      
      details.push({
        metric: 'Futures',
        score: scores.futures,
        max: 15,
        description: parts.join(', ')
      });
    }

    return details;
  }
}
