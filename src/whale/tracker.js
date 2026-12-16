/**
 * Signal Tracker
 * Logs signals to Telegram channel and tracks outcomes
 */

export class SignalTracker {
  constructor(config) {
    this.config = config;
    this.pendingSignals = new Map(); // In-memory tracking for current run
  }

  /**
   * Log signal detection to Telegram channel
   */
  async logSignal(signal) {
    if (!this.config.features.enableSignalLogging) {
      return;
    }

    const channelId = this.config.telegram.logChannelId;
    if (!channelId) {
      console.log('⚠️  No log channel configured, skipping signal logging');
      return;
    }

    const message = this.formatSignalLog(signal);
    
    try {
      await this.sendToChannel(channelId, message);
      
      // Store for outcome tracking
      if (this.config.features.enableOutcomeTracking) {
        this.pendingSignals.set(signal.signalId, {
          ...signal,
          loggedAt: Date.now()
        });
      }
      
      console.log(`📊 Signal logged to channel: ${signal.symbol}`);
    } catch (error) {
      console.error('Failed to log signal:', error.message);
    }
  }

  /**
   * Format signal for channel logging
   */
  formatSignalLog(signal) {
    const { token, exchange, score, metrics, timestamp } = signal;
    
    // Create unique signal ID
    const signalId = `${exchange}_${token.baseAsset}${token.quoteAsset}_${new Date(timestamp).getTime()}`;
    signal.signalId = signalId;
    
    const hashId = signalId.substring(signalId.length - 6).toUpperCase();
    
    let message = `🐋 **SIGNAL DETECTED #${hashId}**\\n\\n`;
    
    message += `**Token:** ${token.baseAsset}/${token.quoteAsset}\\n`;
    message += `**Exchange:** ${exchange}\\n`;
    message += `**Score:** ${score.total}/100 [${score.grade}]\\n`;
    message += `**Confidence:** ${score.confidence}\\n`;
    message += `**Time:** ${new Date(timestamp).toISOString()}\\n\\n`;
    
    message += `**Entry Price:** $${this.formatPrice(token.price)}\\n`;
    message += `**24h Volume:** $${this.formatVolume(token.volumeUSD)}\\n`;
    message += `**24h Change:** ${token.priceChange24h >= 0 ? '+' : ''}${token.priceChange24h.toFixed(2)}%\\n\\n`;
    
    message += `**Metrics Detected:**\\n`;
    
    for (const detail of score.details) {
      const percent = ((detail.score / detail.max) * 100).toFixed(0);
      message += `• ${detail.metric}: ${detail.score}/${detail.max} (${percent}%)\\n`;
      if (detail.description) {
        message += `  _${detail.description}_\\n`;
      }
    }
    
    message += `\\n`;
    message += `#${token.baseAsset}${token.quoteAsset} #${exchange} #Score${score.total} #${score.grade}Grade\\n`;
    message += `#Signal${hashId}`;
    
    return message;
  }

  /**
   * Track outcome for a signal
   */
  async trackOutcome(signalId, interval, currentPrice, entryPrice) {
    if (!this.config.features.enableOutcomeTracking) {
      return;
    }

    const channelId = this.config.telegram.logChannelId;
    if (!channelId) return;

    const signal = this.pendingSignals.get(signalId);
    if (!signal) return;

    const priceChange = ((currentPrice - entryPrice) / entryPrice) * 100;
    const hashId = signalId.substring(signalId.length - 6).toUpperCase();
    
    const isSuccess = Math.abs(priceChange) >= this.config.tracking.successThreshold;
    const result = isSuccess ? '✅ TRUE POSITIVE' : '⚠️ NO SIGNIFICANT MOVE';
    
    let message = `📊 **OUTCOME UPDATE #${hashId}**\\n\\n`;
    message += `**Token:** ${signal.token.baseAsset}/${signal.token.quoteAsset}\\n`;
    message += `**Exchange:** ${signal.exchange}\\n\\n`;
    message += `**Entry:** $${this.formatPrice(entryPrice)}\\n`;
    message += `**Current:** $${this.formatPrice(currentPrice)}\\n`;
    message += `**Change:** ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}%\\n\\n`;
    message += `**Time Elapsed:** ${interval} minutes\\n`;
    message += `**Result:** ${result}\\n\\n`;
    
    if (isSuccess) {
      message += `#Win #Signal${hashId}`;
    } else {
      message += `#NoMove #Signal${hashId}`;
    }

    try {
      await this.sendToChannel(channelId, message);
      console.log(`📈 Outcome tracked: ${signal.symbol} (${interval}min, ${priceChange.toFixed(2)}%)`);
    } catch (error) {
      console.error('Failed to track outcome:', error.message);
    }

    // Remove from tracking after 24h
    if (interval >= 1440) {
      this.pendingSignals.delete(signalId);
    }
  }

  /**
   * Send message to Telegram channel
   */
  async sendToChannel(channelId, message) {
    const url = `https://api.telegram.org/bot${this.config.telegram.botToken}/sendMessage`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: channelId,
        text: message,
        parse_mode: 'Markdown',
        disable_web_page_preview: true
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Telegram API error: ${error}`);
    }

    return await response.json();
  }

  /**
   * Get pending signals for outcome tracking
   */
  getPendingSignals() {
    return Array.from(this.pendingSignals.values());
  }

  /**
   * Format price with appropriate decimals
   */
  formatPrice(price) {
    if (price >= 1000) return price.toFixed(2);
    if (price >= 1) return price.toFixed(4);
    if (price >= 0.001) return price.toFixed(6);
    return price.toFixed(8);
  }

  /**
   * Format volume in K/M/B
   */
  formatVolume(volume) {
    if (volume >= 1e9) return `${(volume / 1e9).toFixed(2)}B`;
    if (volume >= 1e6) return `${(volume / 1e6).toFixed(2)}M`;
    if (volume >= 1e3) return `${(volume / 1e3).toFixed(2)}K`;
    return volume.toFixed(2);
  }
}
