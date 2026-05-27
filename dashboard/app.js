/**
 * Sub-Microsecond LOB Engine - Interactive Frontend Ingestion Simulation
 * Handcrafted for professional visual demonstration and real-time canvas visualization
 */

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const playbackBtn = document.getElementById('playback-btn');
    const resetBtn = document.getElementById('reset-btn');
    const streamSpeedInput = document.getElementById('stream-speed');
    const speedValSpan = document.getElementById('speed-val');
    const bookDepthSelect = document.getElementById('book-depth-select');
    
    const bidsContainer = document.getElementById('bids-list-container');
    const asksContainer = document.getElementById('asks-list-container');
    const bookStatusBadge = document.getElementById('book-status');
    
    // Metrics
    const statLatency = document.getElementById('stat-latency');
    const statTicks = document.getElementById('stat-ticks');
    const statSpread = document.getElementById('stat-spread');
    const statImbalance = document.getElementById('stat-imbalance');
    
    // SOR Elements
    const exSlippageA = document.getElementById('ex-slippage-a');
    const exFillA = document.getElementById('ex-fill-a');
    const exSlippageB = document.getElementById('ex-slippage-b');
    const exFillB = document.getElementById('ex-fill-b');
    const arbPathA = document.getElementById('arb-path-a');
    const arbPathB = document.getElementById('arb-path-b');
    const arbSummary = document.getElementById('arb-summary');
    
    // Logs
    const logsFeed = document.getElementById('transaction-logs-feed');
    
    // Canvas
    const canvas = document.getElementById('depth-canvas');
    const ctx = canvas.getContext('2d');
    
    // Simulation State
    let isStreaming = false;
    let streamInterval = null;
    let ticksCount = 0;
    let currentOrderId = 200000;
    let tickFrequency = parseInt(streamSpeedInput.value); // ticks/sec
    let visualDepth = parseInt(bookDepthSelect.value);
    
    // Order Book Inner Data Structures
    let bids = []; // Array of { price: float, volume: int } sorted desc
    let asks = []; // Array of { price: float, volume: int } sorted asc
    let activeOrders = new Map(); // orderId -> { price, quantity, side }
    
    // Latency trackers
    let latencyAccumulator = 0;
    let totalLatencyTicks = 0;
    
    // Initialize Book state
    function initBook() {
        bids = [];
        asks = [];
        activeOrders.clear();
        ticksCount = 0;
        latencyAccumulator = 0;
        totalLatencyTicks = 0;
        
        let startPrice = 100.00;
        // Seed bids
        for (let i = 0; i < 20; i++) {
            let price = startPrice - 0.01 - (i * 0.01);
            let volume = Math.floor(Math.random() * 80) + 10;
            bids.push({ price: parseFloat(price.toFixed(2)), volume });
            
            let orderId = currentOrderId++;
            activeOrders.set(orderId, { price, quantity: volume, side: 'B' });
        }
        // Seed asks
        for (let i = 0; i < 20; i++) {
            let price = startPrice + 0.01 + (i * 0.01);
            let volume = Math.floor(Math.random() * 80) + 10;
            asks.push({ price: parseFloat(price.toFixed(2)), volume });
            
            let orderId = currentOrderId++;
            activeOrders.set(orderId, { price, quantity: volume, side: 'S' });
        }
        
        renderBook();
        updateStats();
        updateSOR();
        renderDepthCanvas();
        
        logsFeed.innerHTML = '<div class="log-row-placeholder">Reconstructed LOB state initialized. Awaiting pipeline stream.</div>';
    }

    // Adjust Canvas size for High DPI screens
    function resizeCanvas() {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * window.devicePixelRatio;
        canvas.height = rect.height * window.devicePixelRatio;
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        renderDepthCanvas();
    }
    
    window.addEventListener('resize', resizeCanvas);
    
    // Format helper
    function formatCurrency(val) {
        return val.toFixed(2);
    }
    
    // Render Order Book UI Columns
    function renderBook() {
        // Render Bids
        bidsContainer.innerHTML = '';
        const displayBids = bids.slice(0, visualDepth);
        let maxBidVol = Math.max(...bids.map(b => b.volume), 1);
        
        displayBids.forEach(bid => {
            const row = document.createElement('div');
            row.className = 'level-row';
            
            const fillWidth = (bid.volume / maxBidVol) * 100;
            
            row.innerHTML = `
                <div class="depth-visual-bar" style="width: ${fillWidth}%"></div>
                <span class="vol-val">${bid.volume}</span>
                <span class="price-val">${formatCurrency(bid.price)}</span>
            `;
            bidsContainer.appendChild(row);
        });
        
        // Render Asks
        asksContainer.innerHTML = '';
        const displayAsks = asks.slice(0, visualDepth);
        let maxAskVol = Math.max(...asks.map(a => a.volume), 1);
        
        displayAsks.forEach(ask => {
            const row = document.createElement('div');
            row.className = 'level-row';
            
            const fillWidth = (ask.volume / maxAskVol) * 100;
            
            row.innerHTML = `
                <div class="depth-visual-bar" style="width: ${fillWidth}%"></div>
                <span class="price-val">${formatCurrency(ask.price)}</span>
                <span class="vol-val">${ask.volume}</span>
            `;
            asksContainer.appendChild(row);
        });
    }
    
    // Stats calculation
    function updateStats() {
        if (bids.length === 0 || asks.length === 0) return;
        
        const bestBid = bids[0].price;
        const bestAsk = asks[0].price;
        const spread = parseFloat((bestAsk - bestBid).toFixed(2));
        
        // Imbalance = (BidVol - AskVol) / (BidVol + AskVol)
        const bidVolSum = bids.slice(0, 10).reduce((sum, b) => sum + b.volume, 0);
        const askVolSum = asks.slice(0, 10).reduce((sum, a) => sum + a.volume, 0);
        const imbalance = (bidVolSum - askVolSum) / (bidVolSum + askVolSum);
        
        // Simulating sub-microsecond processing engine latency (nanoseconds)
        const currentLatency = Math.floor(Math.random() * 45) + 65; // 65-110 ns
        latencyAccumulator += currentLatency;
        totalLatencyTicks++;
        const avgLatency = Math.floor(latencyAccumulator / totalLatencyTicks);
        
        statLatency.innerText = `${avgLatency} ns`;
        statTicks.innerText = ticksCount.toLocaleString();
        statSpread.innerText = `${spread.toFixed(2)} pts`;
        statImbalance.innerText = imbalance.toFixed(3);
    }
    
    // Real-time SOR slip and fill updates
    function updateSOR() {
        const baseSlippageA = 0.08 + (Math.random() * 0.05);
        const baseSlippageB = 0.15 + (Math.random() * 0.12);
        
        const fillRateA = 99.4 + (Math.random() * 0.5);
        const fillRateB = 98.1 + (Math.random() * 1.2);
        
        const delayA = 1.15 + (Math.sin(ticksCount / 40) * 0.15);
        const delayB = 2.10 + (Math.cos(ticksCount / 30) * 0.35);
        
        exSlippageA.innerText = `${baseSlippageA.toFixed(3)} pts`;
        exFillA.innerText = `${fillRateA.toFixed(2)}%`;
        
        exSlippageB.innerText = `${baseSlippageB.toFixed(3)} pts`;
        exFillB.innerText = `${fillRateB.toFixed(2)}%`;
        
        arbPathA.innerText = `${delayA.toFixed(2)} ms`;
        arbPathB.innerText = `${delayB.toFixed(2)} ms`;
        
        if (delayB - delayA > 1.0) {
            arbSummary.innerText = `⚡ Network Arbitrage Opportunity: Path Alpha outperforms Beta by ${(delayB - delayA).toFixed(2)} ms. Ingestion route locked to Alpha.`;
            arbSummary.style.borderLeftColor = 'var(--color-emerald)';
        } else {
            arbSummary.innerText = `SOR routing optimizations evaluate millisecond differences dynamically to minimize execution delay. Current routes stable.`;
            arbSummary.style.borderLeftColor = 'var(--color-indigo)';
        }
    }
    
    // Draw real-time Order Book depth curve on HTML5 Canvas
    function renderDepthCanvas() {
        const width = canvas.width / window.devicePixelRatio;
        const height = canvas.height / window.devicePixelRatio;
        
        ctx.clearRect(0, 0, width, height);
        
        if (bids.length === 0 || asks.length === 0) return;
        
        // Margins
        const paddingLeft = 10;
        const paddingRight = 10;
        const paddingTop = 15;
        const paddingBottom = 15;
        
        const chartWidth = width - paddingLeft - paddingRight;
        const chartHeight = height - paddingTop - paddingBottom;
        
        // Gather display slices
        const chartBids = [...bids].reverse(); // reverse bids to go from low price to high price
        const chartAsks = [...asks];
        
        // Calculate cumulative volumes
        let bidCum = [];
        let runningBidSum = 0;
        chartBids.forEach(b => {
            runningBidSum += b.volume;
            bidCum.push({ price: b.price, volume: runningBidSum });
        });
        
        let askCum = [];
        let runningAskSum = 0;
        chartAsks.forEach(a => {
            runningAskSum += a.volume;
            askCum.push({ price: a.price, volume: runningAskSum });
        });
        
        const minPrice = bidCum[0].price;
        const maxPrice = askCum[askCum.length - 1].price;
        const priceRange = maxPrice - minPrice;
        
        const maxVolume = Math.max(runningBidSum, runningAskSum, 1);
        
        function getX(price) {
            return paddingLeft + ((price - minPrice) / priceRange) * chartWidth;
        }
        
        function getY(volume) {
            return paddingTop + chartHeight - (volume / maxVolume) * chartHeight;
        }
        
        // Draw Grid Lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 5; i++) {
            let x = paddingLeft + (chartWidth / 5) * i;
            ctx.beginPath();
            ctx.moveTo(x, paddingTop);
            ctx.lineTo(x, paddingTop + chartHeight);
            ctx.stroke();
            
            let y = paddingTop + (chartHeight / 5) * i;
            ctx.beginPath();
            ctx.moveTo(paddingLeft, y);
            ctx.lineTo(paddingLeft + chartWidth, y);
            ctx.stroke();
        }
        
        // Draw Mid-point separator
        const midPrice = (bids[0].price + asks[0].price) / 2;
        const midX = getX(midPrice);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(midX, paddingTop);
        ctx.lineTo(midX, paddingTop + chartHeight);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // Write mid price label
        ctx.fillStyle = 'var(--text-secondary)';
        ctx.font = '10px Outfit';
        ctx.textAlign = 'center';
        ctx.fillText(`Mid: ${formatCurrency(midPrice)}`, midX, paddingTop - 4);
        
        // Fill Bid Area
        ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
        ctx.strokeStyle = 'var(--color-emerald)';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.moveTo(getX(bidCum[0].price), getY(0));
        bidCum.forEach(b => {
            ctx.lineTo(getX(b.price), getY(b.volume));
        });
        ctx.lineTo(getX(bidCum[bidCum.length - 1].price), getY(0));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        
        // Fill Ask Area
        ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
        ctx.strokeStyle = 'var(--color-red)';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.moveTo(getX(askCum[0].price), getY(0));
        askCum.forEach(a => {
            ctx.lineTo(getX(a.price), getY(a.volume));
        });
        ctx.lineTo(getX(askCum[askCum.length - 1].price), getY(0));
        ctx.lineTo(getX(askCum[askCum.length - 1].price), getY(0));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
    
    // Ingest simulated raw transaction packet (Add, Modify, Cancel)
    function simulateTick() {
        ticksCount++;
        
        const actionRand = Math.random();
        let action = 'A';
        if (actionRand > 0.8) action = 'C';
        else if (actionRand > 0.5) action = 'M';
        
        const side = Math.random() > 0.5 ? 'B' : 'S';
        const logId = currentOrderId++;
        
        let msg = '';
        let actClass = 'add';
        
        if (action === 'A') {
            // Add new order near spread
            let priceOffset = Math.floor(Math.random() * 10) * 0.01;
            let price = 0;
            if (side === 'B') {
                price = bids[0].price - priceOffset;
                // Clamp price
                price = parseFloat(Math.max(price, 95.00).toFixed(2));
                let vol = Math.floor(Math.random() * 45) + 5;
                
                // Add to array
                let level = bids.find(b => b.price === price);
                if (level) {
                    level.volume += vol;
                } else {
                    bids.push({ price, volume: vol });
                    bids.sort((x, y) => y.price - x.price);
                }
                msg = `ADD ORDER #${logId} | BUY | P: ${formatCurrency(price)} | Q: ${vol}`;
            } else {
                price = asks[0].price + priceOffset;
                price = parseFloat(Math.min(price, 105.00).toFixed(2));
                let vol = Math.floor(Math.random() * 45) + 5;
                
                let level = asks.find(a => a.price === price);
                if (level) {
                    level.volume += vol;
                } else {
                    asks.push({ price, volume: vol });
                    asks.sort((x, y) => x.price - y.price);
                }
                msg = `ADD ORDER #${logId} | SELL | P: ${formatCurrency(price)} | Q: ${vol}`;
                actClass = 'add';
            }
            activeOrders.set(logId, { price, quantity: Math.floor(Math.random() * 20) + 5, side });
        } else if (action === 'M' && bids.length > 2 && asks.length > 2) {
            // Modify existing level volume
            actClass = 'modify';
            if (side === 'B') {
                const targetIdx = Math.floor(Math.random() * Math.min(bids.length, 10));
                const oldVol = bids[targetIdx].volume;
                const newVol = Math.floor(Math.random() * 60) + 5;
                bids[targetIdx].volume = newVol;
                msg = `MODIFY LEVEL | BUY | P: ${formatCurrency(bids[targetIdx].price)} | Q: ${oldVol} -> ${newVol}`;
            } else {
                const targetIdx = Math.floor(Math.random() * Math.min(asks.length, 10));
                const oldVol = asks[targetIdx].volume;
                const newVol = Math.floor(Math.random() * 60) + 5;
                asks[targetIdx].volume = newVol;
                msg = `MODIFY LEVEL | SELL | P: ${formatCurrency(asks[targetIdx].price)} | Q: ${oldVol} -> ${newVol}`;
            }
        } else if (bids.length > 2 && asks.length > 2) {
            // Cancel some order volume or remove a level
            actClass = 'cancel';
            if (side === 'B') {
                const targetIdx = Math.floor(Math.random() * Math.min(bids.length, 10));
                const p = bids[targetIdx].price;
                const v = bids[targetIdx].volume;
                bids.splice(targetIdx, 1);
                msg = `CANCEL LEVEL | BUY | P: ${formatCurrency(p)} | Q: ${v}`;
            } else {
                const targetIdx = Math.floor(Math.random() * Math.min(asks.length, 10));
                const p = asks[targetIdx].price;
                const v = asks[targetIdx].volume;
                asks.splice(targetIdx, 1);
                msg = `CANCEL LEVEL | SELL | P: ${formatCurrency(p)} | Q: ${v}`;
            }
        }
        
        // Ensure book invariants are kept (cross order protection)
        if (bids.length > 0 && asks.length > 0 && bids[0].price >= asks[0].price) {
            // Perform simulated execution / matching engine execution
            const matchPrice = bids[0].price;
            const matchVol = Math.min(bids[0].volume, asks[0].volume);
            
            bids[0].volume -= matchVol;
            asks[0].volume -= matchVol;
            
            msg += ` => [CROSS MATCH] EXEC ${matchVol} shares @ P: ${formatCurrency(matchPrice)}`;
            
            if (bids[0].volume === 0) bids.shift();
            if (asks[0].volume === 0) asks.shift();
        }
        
        // Clean up boundary sizes
        if (bids.length > 40) bids.pop();
        if (asks.length > 40) asks.pop();
        
        // If arrays depleted, re-seed
        if (bids.length < 5 || asks.length < 5) {
            initBook();
            return;
        }
        
        // UI Refreshes
        renderBook();
        updateStats();
        updateSOR();
        renderDepthCanvas();
        addLog(action, msg, actClass);
    }
    
    // Add item to custom log viewport
    function addLog(action, message, actClass) {
        const timeStr = new Date().toISOString().split('T')[1].slice(0, -1);
        const logRow = document.createElement('div');
        logRow.className = 'log-row';
        
        let label = 'INGEST';
        if (actClass === 'add') label = 'ADD';
        if (actClass === 'modify') label = 'MOD';
        if (actClass === 'cancel') label = 'CNCL';
        
        logRow.innerHTML = `
            <span class="log-time">[${timeStr}]</span>
            <span class="log-action ${actClass}">${label}</span>
            <span class="log-msg">${message}</span>
        `;
        
        logsFeed.insertBefore(logRow, logsFeed.firstChild);
        
        // Limit log row nodes for performance
        if (logsFeed.children.length > 60) {
            logsFeed.removeChild(logsFeed.lastChild);
        }
    }
    
    // Controls Integration
    playbackBtn.addEventListener('click', () => {
        if (isStreaming) {
            // Stop Stream
            clearInterval(streamInterval);
            isStreaming = false;
            playbackBtn.innerHTML = `
                <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                Start Stream
            `;
            playbackBtn.classList.remove('streaming');
            bookStatusBadge.className = 'badge badge-purple';
            bookStatusBadge.innerText = 'Listening';
        } else {
            // Start Stream
            isStreaming = true;
            playbackBtn.innerHTML = `
                <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16"/></svg>
                Pause Stream
            `;
            playbackBtn.classList.add('streaming');
            bookStatusBadge.className = 'badge badge-emerald';
            bookStatusBadge.innerText = 'Ingesting';
            
            const intervalMs = Math.max(Math.floor(1000 / tickFrequency), 1);
            streamInterval = setInterval(simulateTick, intervalMs);
        }
    });
    
    resetBtn.addEventListener('click', () => {
        const wasStreaming = isStreaming;
        if (isStreaming) {
            playbackBtn.click();
        }
        initBook();
        if (wasStreaming) {
            playbackBtn.click();
        }
        addLog('SYSTEM', 'Limit Order Book fully flushed and reinitialized.', 'modify');
    });
    
    streamSpeedInput.addEventListener('input', (e) => {
        tickFrequency = parseInt(e.target.value);
        speedValSpan.innerText = tickFrequency;
        
        if (isStreaming) {
            // Restart with new frequency
            clearInterval(streamInterval);
            const intervalMs = Math.max(Math.floor(1000 / tickFrequency), 1);
            streamInterval = setInterval(simulateTick, intervalMs);
        }
    });
    
    bookDepthSelect.addEventListener('change', (e) => {
        visualDepth = parseInt(e.target.value);
        renderBook();
    });
    
    // Startup
    initBook();
    setTimeout(resizeCanvas, 100);
});
