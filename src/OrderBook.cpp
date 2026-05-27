#include "OrderBook.hpp"

OrderBook::OrderBook() : best_bid(0), best_ask(0xFFFFFFFF) {
    bids.reserve(100);
    asks.reserve(100);
}

void OrderBook::add_order(uint64_t order_id, uint32_t price, uint32_t quantity, Side side) {
    // 1. Log order to fast lookup
    orders[order_id] = Order{order_id, price, quantity, side};

    // 2. Insert or update the matching price level
    auto& levels = (side == Side::BUY) ? bids : asks;
    
    auto it = std::find_if(levels.begin(), levels.end(), [price](const BookLevel& lvl) {
        return lvl.price == price;
    });

    if (it != levels.end()) {
        it->volume += quantity;
        it->count += 1;
    } else {
        levels.push_back(BookLevel{price, quantity, 1});
    }

    // 3. Sort bids descending, asks ascending
    if (side == Side::BUY) {
        std::sort(bids.begin(), bids.end(), [](const BookLevel& a, const BookLevel& b) {
            return a.price > b.price;
        });
    } else {
        std::sort(asks.begin(), asks.end(), [](const BookLevel& a, const BookLevel& b) {
            return a.price < b.price;
        });
    }

    update_best_prices();
}

void OrderBook::modify_order(uint64_t order_id, uint32_t new_quantity) {
    auto it_order = orders.find(order_id);
    if (it_order == orders.end()) return;

    Order& ord = it_order->second;
    int32_t qty_diff = static_cast<int32_t>(new_quantity) - static_cast<int32_t>(ord.quantity);
    ord.quantity = new_quantity;

    // Adjust target level volume
    auto& levels = (ord.side == Side::BUY) ? bids : asks;
    auto it_level = std::find_if(levels.begin(), levels.end(), [ord](const BookLevel& lvl) {
        return lvl.price == ord.price;
    });

    if (it_level != levels.end()) {
        it_level->volume = static_cast<uint32_t>(static_cast<int32_t>(it_level->volume) + qty_diff);
        if (it_level->volume == 0) {
            levels.erase(it_level);
        }
    }

    update_best_prices();
}

void OrderBook::cancel_order(uint64_t order_id) {
    auto it_order = orders.find(order_id);
    if (it_order == orders.end()) return;

    const Order& ord = it_order->second;

    // Adjust target level
    auto& levels = (ord.side == Side::BUY) ? bids : asks;
    auto it_level = std::find_if(levels.begin(), levels.end(), [ord](const BookLevel& lvl) {
        return lvl.price == ord.price;
    });

    if (it_level != levels.end()) {
        it_level->volume -= ord.quantity;
        it_level->count -= 1;
        if (it_level->volume == 0 || it_level->count == 0) {
            levels.erase(it_level);
        }
    }

    orders.erase(it_order);
    update_best_prices();
}

std::vector<Level> OrderBook::get_bids(size_t depth) const {
    std::vector<Level> result;
    size_t count = std::min(depth, bids.size());
    result.reserve(count);
    
    for (size_t i = 0; i < count; ++i) {
        result.push_back(Level{bids[i].price, bids[i].volume, bids[i].count});
    }
    return result;
}

std::vector<Level> OrderBook::get_asks(size_t depth) const {
    std::vector<Level> result;
    size_t count = std::min(depth, asks.size());
    result.reserve(count);
    
    for (size_t i = 0; i < count; ++i) {
        result.push_back(Level{asks[i].price, asks[i].volume, asks[i].count});
    }
    return result;
}

void OrderBook::update_best_prices() {
    best_bid = bids.empty() ? 0 : bids.front().price;
    best_ask = asks.empty() ? 0xFFFFFFFF : asks.front().price;
}
