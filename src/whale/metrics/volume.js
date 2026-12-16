/**
 * Volume Analyzer
 * Detects volume spikes and acceleration patterns
 * Maximum score: 25 points (15 for spike + 10 for acceleration)
 */

export class VolumeAnalyzer {
  constructor(config) {
    this.config = config;
  }

  /**
   * Analyze volume metrics for a token
   * @returns {Object} {detected, score, details}
   */
  async analyze(exchange, symbol) {
    try {
      const [spike, acceleration] = await Promise.all([
        this.detectVolumeSpike(exchange, symbol),
        this.detectAcceleration(exchange, symbol)
      ]);

      const totalScore = spike.score + acceleration.score;
      const detected = spike.detected || acceleration.detected;

      return {
        detected,
        score: totalScore,
        spike,
        acceleration,
        summary: this.generateSummary(spike, acceleration)
      };
    } catch (error) {
      console.error('Volume analysis error:', error.message);
      return {
        detected: false,
        score: 0,
        error: error.message
      };
    }
  }

  /**
   * Detect volume spike (sudden increase vs average)
   * Score: 0-15 points
   */
  async detectVolumeSpike(exchange, symbol) {
    const volumes = await exchange.getVolumeIntervals(symbol, [15, 60, 240]);
    
    if (!volumes || !volumes['15m'] || !volumes['60m']) {
      return { detected: false, score: 0 };
    }

    // Calculate per-minute rates
    const rate15m = volumes['15m'] / 15;
    const rate60m = volumes['60m'] / 60;
    const rate240m = volumes['240m'] ? volumes['240m'] / 240 : rate60m;

    // Average of longer periods
    const avgRate = (rate60m + rate240m) / 2;
    
    // Spike ratio
    const ratio = avgRate > 0 ? rate15m / avgRate : 0;
    
    // Check minimum volume threshold
    const minVolumeUSD = this.config.thresholds.minVolumeUSD;
    const meetsMinimum = volumes['15m'] >= (minVolumeUSD * 0.25); // 25% of threshold for 15min

    const threshold = this.config.thresholds.volumeSpikeMultiplier;
    const detected = ratio >= threshold && meetsMinimum;

    // Score based on magnitude
    let score = 0;
    if (!meetsMinimum) {
      score = 0;
    } else if (ratio >= 10) {
      score = 15;
    } else if (ratio >= 7) {
      score = 13;
    } else if (ratio >= 5) {
      score = 11;
    } else if (ratio >= 4) {
      score = 9;
    } else if (ratio >= 3) {
      score = 7;
    } else if (ratio >= 2) {
      score = 4;
    }

    return {
      detected,
      score,
      ratio,
      rate15m,
      avgRate,
      volumes,
      meetsMinimum
    };
  }

  /**
   * Detect volume acceleration (increasing over time)
   * Score: 0-10 points
   */
  async detectAcceleration(exchange, symbol) {
    const volumes = await exchange.getVolumeIntervals(symbol, [5, 15, 30, 60]);
    
    if (!volumes || !volumes['5m']) {
      return { detected: false, score: 0 };
    }

    // Calculate per-minute rates
    const rates = {
      '5m': volumes['5m'] / 5,
      '15m': volumes['15m'] / 15,
      '30m': volumes['30m'] ? volumes['30m'] / 30 : volumes['15m'] / 15,
      '60m': volumes['60m'] / 60
    };

    // Check if volume is accelerating
    const accel1 = rates['5m'] > rates['15m'] * 1.5;  // Recent 5m significantly higher than 15m avg
    const accel2 = rates['15m'] > rates['30m'] * 1.3; // 15m higher than 30m
    const accel3 = rates['30m'] > rates['60m'] * 1.2; // 30m higher than 60m

    const isAccelerating = accel1 && (accel2 || accel3);
    
    // Overall acceleration factor
    const accelerationFactor = rates['5m'] / rates['60m'];

    // Score based on acceleration strength
    let score = 0;
    if (isAccelerating) {
      if (accelerationFactor >= 5) {
        score = 10;
      } else if (accelerationFactor >= 4) {
        score = 8;
      } else if (accelerationFactor >= 3) {
        score = 6;
      } else if (accelerationFactor >= 2) {
        score = 4;
      } else {
        score = 2;
      }
    }

    return {
      detected: isAccelerating,
      score,
      accelerationFactor,
      rates,
      checks: { accel1, accel2, accel3 }
    };
  }

  /**
   * Generate human-readable summary
   */
  generateSummary(spike, acceleration) {
    const parts = [];

    if (spike.detected) {
      parts.push(`Volume spike ${spike.ratio.toFixed(1)}x average`);
    }

    if (acceleration.detected) {
      parts.push(`Accelerating ${acceleration.accelerationFactor.toFixed(1)}x`);
    }

    return parts.length > 0 ? parts.join(', ') : 'Normal volume';
  }
}
