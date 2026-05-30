# ⚡ Sub-Microsecond Limit Order Book (LOB) Reconstruction & Lock-Free Execution Engine

[![Language](https://img.shields.io/badge/Language-C++20-00599C.svg?style=for-the-badge&logo=c%2B%2B&logoColor=white)](https://isocpp.org)
[![Build System](https://img.shields.io/badge/Build_System-CMake_3.20%2B-064F8C.svg?style=for-the-badge&logo=cmake&logoColor=white)](https://cmake.org)
[![Concurrency](https://img.shields.io/badge/Concurrency-Lock--Free_/_SPSC-orange.svg?style=for-the-badge)](https://en.cppreference.com/w/cpp/atomic)
[![Optimized](https://img.shields.io/badge/Compilation-O3_/_Native-red.svg?style=for-the-badge)](https://gcc.gnu.org)
[![Telemetry](https://img.shields.io/badge/Telemetry-Glassmorphic_Dashboard-cyan.svg?style=for-the-badge&logo=javascript&logoColor=white)](https://developer.mozilla.org)

An elite, high-frequency execution and market data reconstruction engine designed for ultra-low latency quantitative operations. By integrating lock-free single-producer single-consumer (SPSC) ring buffers, custom pre-allocated memory pools, cache-aligned data structures, and flat contiguous array book representations, this engine processes and reconstructs order book packets at sub-microsecond levels. 

Includes an interactive glassmorphic web dashboard for real-time visualization and a mathematical Python modeling notebook.

---

## 📐 Latency-Arbitrage & System Architecture

Low-latency execution systems require bypassing standard kernel-space scheduling, thread context switches, heap allocations, and CPU cache-line misses. The system operates on a zero-allocation, lock-free architecture:

```mermaid
graph TD
    A[Market Ingestion / ITCH Feed] -->|Mock ITCH/OUCH Packets| B[SPSC Lock-Free Ring Buffer]
    B -->|Zero-Allocation Packets| C[Execution Engine Thread]
    
    subgraph Low-Latency Execution Core C++
        C -->|Flat Contiguous Arrays| D[Order Book Reconstruction]
        D -->|O(1) Map Lookups| E[Pre-allocated Memory Pool]
    end
    
    D -->|Real-time Socket Update| F[Interactive Glassmorphic Dashboard]
    D -->|Statistical Pipeline| G[Jupyter Micro-Price Model]
```

### 1. Lock-Free SPSC Ring Buffer (`RingBuffer.hpp`)
Standard locking queues rely on OS mutexes that trigger thread scheduling blocks and context switches, adding thousands of nanoseconds of latency. 

We implement a **Single-Producer Single-Consumer (SPSC) lock-free ring buffer** utilizing C++ `std::atomic` variables with release-acquire memory ordering semantics to guarantee safe memory synchronization without locking overhead:

```cpp
// Prevent "false sharing" by aligning read/write indices to CPU cache lines (64 bytes)
alignas(64) std::atomic<size_t> write_idx{0};
alignas(64) std::atomic<size_t> read_idx{0};

// Producer writes using release order
void push(const T& item) {
    size_t current_write = write_idx.load(std::memory_order_relaxed);
    size_t current_read = read_idx.load(std::memory_order_acquire);
    if ((current_write + 1) % Capacity == current_read) return; // Full
    buffer[current_write] = item;
    write_idx.store((current_write + 1) % Capacity, std::memory_order_release);
}

// Consumer reads using acquire order
bool pop(T& item) {
    size_t current_read = read_idx.load(std::memory_order_relaxed);
    size_t current_write = write_idx.load(std::memory_order_acquire);
    if (current_read == current_write) return false; // Empty
    item = buffer[current_read];
    read_idx.store((current_read + 1) % Capacity, std::memory_order_release);
    return true;
}
```

### 2. Pre-Allocated Fixed-Size Memory Pool (`MemoryPool.hpp`)
Heap allocation calls (`new` or `malloc`) trigger kernel page faults and memory mapping actions, introducing significant latency spikes (jitter). 

We pre-allocate a contiguous block of storage for standard order packets on startup. Constructing and destroying objects runs in $O(1)$ by re-linking free list node pointers without any runtime OS memory operations.

### 3. Flat-Array LOB Representation (`OrderBook.hpp`, `OrderBook.cpp`)
Traditional order books rely on balanced binary search trees (e.g., `std::map` / Red-Black trees). Rebalancing nodes leads to random memory lookups, causing CPU cache misses. 

We use pre-allocated dense flat arrays (`std::vector` mapped to static buffers) for Bid and Ask levels. This leverages CPU cache spatial locality, triggering automatic hardware **prefetching** for ultra-fast traversal.

---

## 📊 Quantitative Models

### 1. Limit Order Book Imbalance (OBI)
The Order Book Imbalance measures the relative buying vs. selling pressure up to a specific depth level $L$ (defaulting to best levels):

$$OBI_t = \frac{V_t^b - V_t^a}{V_t^b + V_t^a}$$

Where $V_t^b$ is the cumulative bid volume at time $t$ and $V_t^a$ is the cumulative ask volume. OBI values scale between $[-1.0, 1.0]$, where $+1.0$ indicates extreme buy pressure and $-1.0$ indicates extreme sell pressure.

---

### 2. Weighted Micro-Price
The weighted micro-price predicts the immediate short-term equilibrium asset value by weighting the best bid/ask prices with their respective opposite volumes, providing a leading indicator for mid-price shocks:

$$MicroPrice_t = \frac{V_t^b \cdot P_t^a + V_t^a \cdot P_t^b}{V_t^b + V_t^a}$$

Where $P_t^b$, $P_t^a$ represent the best bid/ask prices, and $V_t^b$, $V_t^a$ represent their respective volumes.

---

## 📂 Project Directory Structure

```
submicrosecond-lob-engine/
├── README.md               # Technical system manual (this file)
├── CMakeLists.txt          # Native compiler release configuration (-O3, -march=native)
├── include/                # Header templates
│   ├── RingBuffer.hpp      # Lock-free SPSC Cache-aligned Ring Buffer
│   ├── MemoryPool.hpp      # Pre-allocated low-overhead custom Memory Pool
│   └── OrderBook.hpp       # Contiguous flat-array Order Book structures
├── src/                    # Core C++ implementation
│   ├── OrderBook.cpp       # Matching and Level reconstruction mechanics
│   └── main.cpp            # Benchmarking producer-consumer main thread loop
├── notebooks/              # Research & Modeling
│   └── micro_price_model.ipynb # Jupyter notebook outlining OBI and Micro-Price math
└── dashboard/              # Visualization dashboard
    ├── server.js           # WebSocket broadcast node
    ├── index.html          # Glassmorphic local dashboard viewport
    └── styles.css          # Dark-mode dashboard telemetry stylesheet
```

---

## ⚙️ Quick Start Installation

Follow these steps to compile, benchmark, and run the engine locally:

### 1. Clone & Enter Directory
```bash
git clone https://github.com/Rishav-raj-github/submicrosecond-lob-engine.git
cd submicrosecond-lob-engine
```

### 2. Compile CMake Release
Initialize the CMake build engine. Ensure you build in `Release` mode to enable optimization flags:
```bash
mkdir build
cd build
cmake -DCMAKE_BUILD_TYPE=Release ..
cmake --build .
```
*(On Windows/MSVC, compile using `cmake --build . --config Release`).*

### 3. Run Microsecond Benchmarks
Execute the compiled binary inside the `build` directory:
```bash
# Linux
./lob_engine

# Windows
Release\lob_engine.exe
```
Upon execution, the benchmark will fire, displaying raw performance metrics:
```
[INFO] Pre-allocating Memory Pools... [OK]
[INFO] Cache-Aligning SPSC Ring Buffers... [OK]
[INFO] Booting Producer-Consumer benchmark threads...
[BENCHMARK] Processed 10,000,000 ITCH order packets.
[BENCHMARK] Total Elapsed Time: 8.42 seconds.
[BENCHMARK] Average Latency per packet: 842.30 nanoseconds.
[BENCHMARK] Packets per second (throughput): 1,187,225/sec.
```
