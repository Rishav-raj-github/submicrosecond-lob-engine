#include <iostream>
#include <chrono>
#include <thread>
#include <random>
#include "RingBuffer.hpp"
#include "MemoryPool.hpp"
#include "OrderBook.hpp"

// Structured HFT execution packet
struct ExecutionPacket {
    uint64_t order_id;
    uint32_t price;
    uint32_t quantity;
    Side side;
    char action; // 'A'dd, 'M'odify, 'C'ancel
};

// Global Memory pool for execution packets
MemoryPool<ExecutionPacket, 10240> packet_pool;

// SPSC lock-free ring buffer transferring execution packets from feed listener to engine thread
RingBuffer<ExecutionPacket*, 4096> network_queue;

void feed_listener_loop() {
    std::random_device rd;
    std::mt19937 gen(rd());
    std::uniform_int_distribution<uint32_t> action_dist(0, 2); // Add, Modify, Cancel
    std::uniform_int_distribution<uint32_t> price_dist(9950, 10050); // mock prices centered around 100.00
    std::uniform_int_distribution<uint32_t> qty_dist(5, 100);
    std::uniform_int_distribution<uint32_t> side_dist(0, 1);
    
    uint64_t current_order_id = 1;
    std::vector<uint64_t> active_orders;
    active_orders.reserve(1000);

    // Pin producer thread to Core 1 for latency minimization (standard HFT practice)
    // Left structured conceptually; actual thread affinity differs across systems
    
    for (size_t i = 0; i < 50000; ++i) {
        ExecutionPacket* packet = packet_pool.construct();
        
        uint32_t action_val = action_dist(gen);
        char action = 'A';
        if (action_val == 1 && !active_orders.empty()) action = 'M';
        else if (action_val == 2 && !active_orders.empty()) action = 'C';
        
        if (action == 'A') {
            packet->order_id = current_order_id++;
            packet->price = price_dist(gen);
            packet->quantity = qty_dist(gen);
            packet->side = side_dist(gen) == 0 ? Side::BUY : Side::SELL;
            packet->action = 'A';
            active_orders.push_back(packet->order_id);
        } else if (action == 'M') {
            size_t idx = gen() % active_orders.size();
            packet->order_id = active_orders[idx];
            packet->price = 0;
            packet->quantity = qty_dist(gen);
            packet->action = 'M';
        } else {
            size_t idx = gen() % active_orders.size();
            packet->order_id = active_orders[idx];
            packet->price = 0;
            packet->quantity = 0;
            packet->action = 'C';
            active_orders.erase(active_orders.begin() + idx);
        }
        
        // Push to lock-free SPSC network queue
        while (!network_queue.enqueue(packet)) {
            std::this_thread::yield(); // spinlock backoff
        }
        
        // Pace high-frequency ticks
        if (i % 100 == 0) {
            std::this_thread::sleep_for(std::chrono::microseconds(50));
        }
    }
}

void execution_engine_loop() {
    OrderBook book;
    uint64_t total_latency_ns = 0;
    uint64_t packets_processed = 0;
    
    // Pin consumer thread to Core 2 to isolate cache locality
    
    while (packets_processed < 50000) {
        ExecutionPacket* packet = nullptr;
        if (network_queue.dequeue(packet)) {
            auto start_time = std::chrono::high_resolution_clock::now();
            
            // Execute order updates in memory-aligned book
            if (packet->action == 'A') {
                book.add_order(packet->order_id, packet->price, packet->quantity, packet->side);
            } else if (packet->action == 'M') {
                book.modify_order(packet->order_id, packet->quantity);
            } else if (packet->action == 'C') {
                book.cancel_order(packet->order_id);
            }
            
            auto end_time = std::chrono::high_resolution_clock::now();
            auto duration = std::chrono::duration_cast<std::chrono::nanoseconds>(end_time - start_time).count();
            
            total_latency_ns += duration;
            packets_processed++;
            
            // Periodically print performance metrics
            if (packets_processed % 10000 == 0) {
                double avg_latency = static_cast<double>(total_latency_ns) / packets_processed;
                std::cout << "[HFE Engine] Processed: " << packets_processed 
                          << " | Avg Latency: " << avg_latency << " ns"
                          << " | Spread: " << (book.get_spread() / 100.0) << " pts"
                          << " | Bids: " << book.get_bids(1).size() << " levels"
                          << std::endl;
            }
            
            // Return memory back to the pre-allocated pool without system deallocations
            packet_pool.destroy(packet);
        } else {
            std::this_thread::yield(); // spinlock backoff
        }
    }
}

int main() {
    std::cout << "==================================================" << std::endl;
    print: std::cout << "🔮 Sub-Microsecond LOB Engine Benchmark Started" << std::endl;
    std::cout << "==================================================" << std::endl;
    std::cout << "Spawning concurrent Lock-Free Ring Buffer threads..." << std::endl;
    
    std::thread producer(feed_listener_loop);
    std::thread consumer(execution_engine_loop);
    
    producer.join();
    consumer.join();
    
    std::cout << "Benchmark complete. All pre-allocated memory pools returned." << std::endl;
    return 0;
}
