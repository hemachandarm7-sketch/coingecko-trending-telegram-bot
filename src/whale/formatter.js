/**
 * Telegram Message Formatter
 * Formats whale signals as Telegram messages
 */

export function formatWhaleAlert(signal) {
  const { token, exchange, score, metrics, timestamp } = signal;
  
  // Choose emoji based on score
  const emoji = score.total >= 80 ? '🚨🐋' : '🐋';
  const urgency = score.isCritical ? ' **CRITICAL**' : '';
  
  let message = `${emoji} **WHALE ALERT${urgency}** [${score.grade}] ${emoji}\\n\\n`;
  
  // Token info
  message += `**Token:** ${token.baseAsset}/${token.quoteAsset}\\n`;
  message += `**Exchange:** ${exchange}\\n`;
  message += `**Score:** ${score.total}/100`;
  
  if (score.confidence) {
    message += ` (${score.confidence} confidence)`;
  }
  
  message += `\\n\\n`;
  
  // Signals detected
  message += `**🎯 Signals Detected:**\\n`;
  
  for (const detail of score.details) {
    const bar = '█'.repeat(Math.floor((detail.score / detail.max) * 10));
    message += `${detail.metric}: ${detail.score}/${detail.max} ${bar}\\n`;
    if (detail.description) {
      message += `  └─ ${detail.description}\\n`;
    }
  }
  
  message += `\\n`;
  
  // Market data
  message += `**📊 Market Data:**\\n`;
  message += `Price: $${formatPrice(token.price)}\\n`;
  message += `24h Change: ${token.priceChange24h >= 0 ? '+' : ''}${token.priceChange24h.toFixed(2)}%\\n`;
  message += `24h Volume: $${formatVolume(token.volumeUSD)}\\n`;
  
  // Add specific metric highlights
  const highlights = buildHighlights(metrics);
  if (highlights.length > 0) {
    message += `\\n**⚡ Key Highlights:**\\n`;
    for (const highlight of highlights) {
      message += `• ${highlight}\\n`;
    }
  }
  
  // Timestamp
  const timeStr = new Date(timestamp).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  
  message += `\\n_Detected: ${timeStr}_`;
  
  return message;
}

/**
 * Build key highlights from metrics
 */
function buildHighlights(metrics) {
  const highlights = [];
  
  // Volume highlights
  if (metrics.volume?.spike?.detected) {
    highlights.push(`Volume spike: ${metrics.volume.spike.ratio.toFixed(1)}x average`);
  }
  
  // Pressure highlights
  if (metrics.pressure?.detected) {
    const p = metrics.pressure;
    if (p.dominantPressure >= 0.75) {
      highlights.push(`Strong ${p.direction} pressure: ${(p.dominantPressure * 100).toFixed(1)}%`);
    }
  }
  
  // Order book highlights
  if (metrics.orderbook?.totalLargeOrders > 0) {
    const walls = metrics.orderbook.totalLargeOrders;
    const side = metrics.orderbook.largeBids.length > metrics.orderbook.largeAsks.length ? 'buy' : 'sell';
    highlights.push(`${walls} large ${side} wall${walls > 1 ? 's' : ''} detected`);
  }
  
  // Whale trades highlights
  if (metrics.trades?.whaleTradeCount > 0) {
    const t = metrics.trades;
    const volumeM = (t.totalWhaleVolume / 1e6).toFixed(2);
    highlights.push(`${t.whaleTradeCount} whale trade${t.whaleTradeCount > 1 ? 's' : ''} ($${volumeM}M total)`);
  }
  
  // Futures highlights
  if (metrics.futures?.available && metrics.futures?.detected) {
    const f = metrics.futures;
    if (f.oiChangePercent !== null && Math.abs(f.oiChangePercent) >= 30) {
      highlights.push(`Open interest ${f.oiChangePercent > 0 ? 'surged' : 'dropped'} ${Math.abs(f.oiChangePercent).toFixed(0)}%`);
    }
  }
  
  return highlights;
}

/**
 * Format price with appropriate decimals
 */
function formatPrice(price) {
  if (price >= 1000) {
    return price.toFixed(2);
  } else if (price >= 1) {
    return price.toFixed(4);
  } else if (price >= 0.001) {
    return price.toFixed(6);
  } else {
    return price.toFixed(8);
  }
}

/**
 * Format volume (USD) in K/M/B
 */
function formatVolume(volume) {
  if (volume >= 1e9) {
    return `${(volume / 1e9).toFixed(2)}B`;
  } else if (volume >= 1e6) {
    return `${(volume / 1e6).toFixed(2)}M`;
  } else if (volume >= 1e3) {
    return `${(volume / 1e3).toFixed(2)}K`;
  } else {
    return volume.toFixed(2);
  }
}
