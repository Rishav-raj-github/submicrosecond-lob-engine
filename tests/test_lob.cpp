#include <iostream>
#include <cassert>
#include <thread>
#include <vector>
#include "MemoryPool.hpp"
#include "RingBuffer.hpp"
#include "OrderBook.hpp"

// Verify that the MemoryPool class works correctly
void test_memory_pool() {
    std::cout << "[TEST] Testing MemoryPool..." << std::endl;
    MemoryPool<int, 64> pool;
    
    int* p1 = pool.allocate();
    assert(p1 != nullptr);
    *p1 = 42;
    
    int* p2 = pool.allocate();
    assert(p2 != nullptr);
    *p2 = 84;
    
    assert(*p1 == 42);
    assert(*p2 == 84);
    
    pool.deallocate(p1);
    pool.deallocate(p2);
    
    int* p3 = pool.construct(100);
    assert(p3 != nullptr);
    assert(*p3 == 100);
    pool.destroy(p3);
    
    std::cout << "[TEST] MemoryPool passed successfully." << std::endl;
}

// Verify that SPSC Ring Buffer works correctly and is thread-safe
void test_ring_buffer() {
    std::cout << "[TEST] Testing RingBuffer..." << std::endl;
    RingBuffer<int, 8> rb;
    
    assert(rb.empty());
    assert(rb.size() == 0);
    
    assert(rb.enqueue(10));
    assert(rb.enqueue(20));
    assert(rb.enqueue(30));
    assert(rb.size() == 3);
    
    int val = 0;
    assert(rb.dequeue(val));
    assert(val == 10);
    assert(rb.dequeue(val));
    assert(val == 20);
    assert(rb.size() == 1);
    
    assert(rb.enqueue(40));
    assert(rb.enqueue(50));
    assert(rb.enqueue(60));
    assert(rb.enqueue(70));
    assert(rb.enqueue(80));
    assert(rb.enqueue(90));
    assert(rb.size() == 7);
    
    // Concurrent Single-Producer Single-Consumer Test
    std::cout << "[TEST] Running concurrent SPSC test on RingBuffer..." << std::endl;
    RingBuffer<int, 1024> rb_concurrent;
    
    std::thread producer([&]() {
        for (int i = 0; i < 5000; ++i) {
            while (!rb_concurrent.enqueue(i)) {
                std::this_thread::yield();
            }
        }
    });
    
    std::thread consumer([&]() {
        int expected = 0;
        int val = 0;
        while (expected < 5000) {
            if (rb_concurrent.dequeue(val)) {
                assert(val == expected);
                expected++;
            } else {
                std::this_thread::yield();
            }
        }
    });
    
    producer.join();
    consumer.join();
    
    std::cout << "[TEST] RingBuffer passed successfully." << std::endl;
}

// Verify that the OrderBook level sorting and modification works correctly
void test_order_book() {
    std::cout << "[TEST] Testing OrderBook..." << std::endl;
    OrderBook book;
    
    assert(book.get_best_bid() == 0);
    assert(book.get_best_ask() == 0xFFFFFFFF);
    
    // Add buy orders
    book.add_order(1, 10000, 100, Side::BUY);
    assert(book.get_best_bid() == 10000);
    
    book.add_order(2, 9990, 50, Side::BUY);
    assert(book.get_best_bid() == 10000);
    
    book.add_order(3, 10010, 150, Side::BUY);
    assert(book.get_best_bid() == 10010);
    
    // Add sell orders (asks)
    book.add_order(4, 10020, 80, Side::SELL);
    book.add_order(5, 10030, 120, Side::SELL);
    assert(book.get_best_ask() == 10020);
    assert(book.get_spread() == 10); // 10020 - 10010
    
    // Modify existing order quantity
    book.modify_order(3, 200);
    auto bids = book.get_bids(5);
    assert(!bids.empty());
    assert(bids[0].price == 10010);
    assert(bids[0].total_volume == 200);
    
    // Cancel and remove order
    book.cancel_order(3);
    assert(book.get_best_bid() == 10000);
    assert(book.get_spread() == 20); // 10020 - 10000
    
    std::cout << "[TEST] OrderBook passed successfully." << std::endl;
}

int main() {
    std::cout << "==========================================" << std::endl;
    std::cout << "🧪 Starting Sub-Microsecond LOB Engine Tests" << std::endl;
    std::cout << "==========================================" << std::endl;
    
    test_memory_pool();
    test_ring_buffer();
    test_order_book();
    
    std::cout << "==========================================" << std::endl;
    std::cout << "✅ All Tests Passed Successfully!" << std::endl;
    std::cout << "==========================================" << std::endl;
    return 0;
}
