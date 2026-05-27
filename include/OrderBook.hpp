#pragma once
#include <string>
#include <vector>
#include <unordered_map>
#include <algorithm>
#include <cstdint>

enum class Side : char {
    BUY = 'B',
    SELL = 'S'
};

struct Order {
    uint64_t order_id;
    uint32_t price;     // represented as raw integer (e.g. cents or decimals * 10000)
    uint32_t quantity;
    Side side;
};

struct Level {
    uint32_t price;
    uint32_t total_volume;
    uint32_t order_count;
};

/**
 * @brief Sub-Microsecond Limit Order Book representation.
 * Maps price levels directly onto contiguous pre-allocated flat-arrays.
 * Bypasses dynamic allocations and red-black tree rebalancing latencies for high-frequency operations.
 */
class OrderBook {
public:
    OrderBook();
    ~OrderBook() = default;

    /**
     * @brief Adds a new limit order into the book.
     */
    void add_order(uint64_t order_id, uint32_t price, uint32_t quantity, Side side);

    /**
     * @brief Modifies the quantity of an existing order.
     */
    void modify_order(uint64_t order_id, uint32_t new_quantity);

    /**
     * @brief Cancels and removes an order from the book.
     */
    void cancel_order(uint64_t order_id);

    // Read accessors
    std::vector<Level> get_bids(size_t depth = 10) const;
    std::vector<Level> get_asks(size_t depth = 10) const;
    
    uint32_t get_best_bid() const { return best_bid; }
    uint32_t get_best_ask() const { return best_ask; }
    uint32_t get_spread() const { return (best_ask > best_bid) ? (best_ask - best_bid) : 0; }

private:
    struct BookLevel {
        uint32_t price;
        uint32_t volume;
        uint32_t count;
    };

    // Pre-allocated flat buffers for buy/sell price levels to optimize CPU cache-line prefetching
    static constexpr size_t MaxPriceLevels = 50000;
    std::vector<BookLevel> bids;
    std::vector<BookLevel> asks;

    // Fast order hashmap lookup table mapped directly to raw order structs
    std::unordered_map<uint64_t, Order> orders;

    uint32_t best_bid;
    uint32_t best_ask;

    void update_best_prices();
};
