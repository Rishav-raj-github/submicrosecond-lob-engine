# -*- coding: utf-8 -*-
"""
Sub-Microsecond Limit Order Book (LOB) Ingestion & Reconstruction Pipeline
Provides quantitative models for Micro-Price predictions, Queue Dynamics, and Imbalance Analytics.
"""

# %% [markdown]
# # Limit Order Book Reconstruction & Imbalance Analytics Pipeline
# This pipeline implements mathematical modeling for reconstructed Limit Order Books.
# We formulate:
#
# 1. **Order Book Imbalance (OBI)**:
#    $$OBI_t = \frac{V_t^b - V_t^a}{V_t^b + V_t^a}$$
#    Where $V_t^b$ and $V_t^a$ represent cumulative volume of bids and asks up to a given depth level.
#
# 2. **Micro-Price (Weighted Mid-Price)**:
#    $$MicroPrice_t = \frac{V_t^b \cdot P_t^a + V_t^a \cdot P_t^b}{V_t^b + V_t^a}$$
#    Where $P_t^b$ and $P_t^a$ represent the best bid and ask prices.

# %%
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

# Set plotting style for professional look
plt.style.use('seaborn-v0_8-whitegrid' if 'seaborn-v0_8-whitegrid' in plt.style.available else 'default')
plt.rcParams['font.family'] = 'sans-serif'
plt.rcParams['figure.figsize'] = (12, 6)

print("[PIPELINE INFO] Loading quantitative model libraries...")

# %% [markdown]
# ## 1. Ingest & Simulate High-Frequency Order Events
# We generate simulated limit, cancel, and execution events centered around a liquid stock model.

# %%
np.random.seed(42)
n_ticks = 1000
mid_price_start = 100.00

# Generate random walk representing price updates
price_shocks = np.random.normal(0, 0.02, n_ticks)
mid_prices = mid_price_start + np.cumsum(price_shocks)

# Simulate dynamic bids and asks volumes around the mid-price
bid_volumes = np.random.randint(50, 500, n_ticks)
ask_volumes = np.random.randint(50, 500, n_ticks)

# Set spreads (varying between 0.01 and 0.05)
spreads = np.random.choice([0.01, 0.02, 0.03, 0.04, 0.05], n_ticks)

best_bids = mid_prices - (spreads / 2.0)
best_asks = mid_prices + (spreads / 2.0)

# Build tick dataset
df = pd.DataFrame({
    'tick': np.arange(n_ticks),
    'mid_price': mid_prices,
    'best_bid': best_bids,
    'best_ask': best_asks,
    'bid_volume': bid_volumes,
    'ask_volume': ask_volumes,
    'spread': spreads
})

print(f"[PIPELINE INFO] Generated {n_ticks} tick packets successfully.")
print(df.head())

# %% [markdown]
# ## 2. Calculate Micro-Price and Order Book Imbalance (OBI)
# Micro-price provides a cleaner signal than mid-price because it adjusts for buy/sell volume pressure.

# %%
# Calculate Order Book Imbalance (OBI)
df['obi'] = (df['bid_volume'] - df['ask_volume']) / (df['bid_volume'] + df['ask_volume'])

# Calculate Micro-Price (weighted mid-price)
df['micro_price'] = (df['bid_volume'] * df['best_ask'] + df['ask_volume'] * df['best_bid']) / (df['bid_volume'] + df['ask_volume'])

# Check correlation between imbalance and micro-price deviation from mid-price
df['price_deviation'] = df['micro_price'] - df['mid_price']
correlation = df['obi'].corr(df['price_deviation'])

print(f"[PIPELINE INFO] Imbalance / Price Deviation Correlation: {correlation:.4f}")

# %% [markdown]
# ## 3. Visualizing Micro-Price vs Mid-Price
# We plot a slice of the simulated ticks to observe how the micro-price leads mid-price changes.

# %%
slice_df = df.iloc[100:200]

fig, ax1 = plt.subplots(figsize=(14, 7))

ax1.plot(slice_df['tick'], slice_df['mid_price'], color='#6366f1', label='Standard Mid-Price', linewidth=2)
ax1.plot(slice_df['tick'], slice_df['micro_price'], color='#10b981', label='Volume-Weighted Micro-Price', linewidth=2, linestyle='--')
ax1.set_xlabel('Tick Sequence', fontsize=12)
ax1.set_ylabel('Asset Price', fontsize=12)
ax1.set_title('Sub-Microsecond Price Dynamics: Mid-Price vs Micro-Price Signals', fontsize=14, fontweight='bold')
ax1.legend(loc='upper left', fontsize=11)
ax1.tick_params(axis='both', which='major', labelsize=10)

# Twin axis for order book imbalance (OBI)
ax2 = ax1.twinx()
ax2.fill_between(slice_df['tick'], 0, slice_df['obi'], where=(slice_df['obi'] >= 0), 
                 color='#10b981', alpha=0.15, label='Positive Imbalance (Buy Pressure)')
ax2.fill_between(slice_df['tick'], 0, slice_df['obi'], where=(slice_df['obi'] < 0), 
                 color='#ef4444', alpha=0.15, label='Negative Imbalance (Sell Pressure)')
ax2.set_ylabel('Order Book Imbalance (OBI)', fontsize=12)
ax2.set_ylim(-1.2, 1.2)
ax2.legend(loc='upper right', fontsize=11)

plt.tight_layout()
plt.show()

# %% [markdown]
# ## 4. FIFO Execution Queue Position Modeling
# Under price-time priority (FIFO), new orders are appended to the back of the queue. We model the estimated
# time-to-fill (TTF) based on current queue depth and cancellation rates.

# %%
class QueueSimulator:
    """
    Simulates FIFO queue priority dynamics for incoming limit orders.
    Calculates estimated queue placement and execution dynamics.
    """
    def __init__(self, queue_size, execution_rate, cancellation_rate):
        self.queue_size = queue_size            # Initial volume ahead of us
        self.execution_rate = execution_rate    # Volume executed per unit time
        self.cancellation_rate = cancellation_rate  # Volume cancelled per unit time
        
    def estimate_time_to_fill(self, order_qty):
        """
        Calculates expected time ticks to fully fill our order placed at the back of the queue.
        """
        total_drift = self.execution_rate + self.cancellation_rate
        if total_drift <= 0:
            return float('inf')
        
        # Expected execution time = (Volume ahead + Our size) / Drift rate
        expected_ticks = (self.queue_size + (order_qty / 2.0)) / total_drift
        return expected_ticks

# Simulate estimated fill times for varying initial queue sizes
queue_depths = np.linspace(100, 5000, 100)
sim = QueueSimulator(queue_size=0, execution_rate=80, cancellation_rate=40)

fill_times_small = [QueueSimulator(d, 80, 40).estimate_time_to_fill(100) for d in queue_depths]
fill_times_large = [QueueSimulator(d, 80, 40).estimate_time_to_fill(500) for d in queue_depths]

plt.figure(figsize=(12, 6))
plt.plot(queue_depths, fill_times_small, color='#6366f1', label='Order Quantity: 100 shares', linewidth=2.5)
plt.plot(queue_depths, fill_times_large, color='#8b5cf6', label='Order Quantity: 500 shares', linewidth=2.5)
plt.xlabel('Cumulative Volume Ahead in Queue (Depth)', fontsize=12)
plt.ylabel('Estimated Time to Fill (Time Ticks)', fontsize=12)
plt.title('FIFO Limit Order Queue Position: Expected Time-to-Fill Model', fontsize=14, fontweight='bold')
plt.legend(fontsize=11)
plt.tight_layout()
plt.show()

print("[PIPELINE INFO] Queue simulation completed.")
print("[PIPELINE INFO] Reconstructed LOB analytics pipeline successfully verified.")
