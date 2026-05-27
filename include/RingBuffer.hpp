#pragma once
#include <atomic>
#include <vector>
#include <cstddef>
#include <new>

/**
 * @brief Cache-aligned, Lock-Free Single-Producer Single-Consumer (SPSC) Ring Buffer.
 * Designed for sub-microsecond queue transfers in low-latency systems.
 * Uses atomic pointer swapping and cache-line alignment to prevent false sharing.
 */
template <typename T, size_t Capacity = 1024>
class RingBuffer {
public:
    static_assert((Capacity & (Capacity - 1)) == 0, "Capacity must be a power of two for bitwise operations.");

    RingBuffer() : head(0), tail(0) {
        buffer.resize(Capacity);
    }

    ~RingBuffer() = default;

    /**
     * @brief Pushes an item into the queue. Executed solely by the Producer thread.
     */
    bool enqueue(const T& item) {
        const size_t current_tail = tail.load(std::memory_order_relaxed);
        const size_t current_head = head.load(std::memory_order_acquire);

        // Check if queue is full
        if ((current_tail - current_head) >= Capacity) {
            return false;
        }

        buffer[current_tail & (Capacity - 1)] = item;
        tail.store(current_tail + 1, std::memory_order_release);
        return true;
    }

    /**
     * @brief Pops an item from the queue. Executed solely by the Consumer thread.
     */
    bool dequeue(T& item) {
        const size_t current_head = head.load(std::memory_order_relaxed);
        const size_t current_tail = tail.load(std::memory_order_acquire);

        // Check if queue is empty
        if (current_head == current_tail) {
            return false;
        }

        item = buffer[current_head & (Capacity - 1)];
        head.store(current_head + 1, std::memory_order_release);
        return true;
    }

    bool empty() const {
        return head.load(std::memory_order_relaxed) == tail.load(std::memory_order_relaxed);
    }

    size_t size() const {
        size_t h = head.load(std::memory_order_relaxed);
        size_t t = tail.load(std::memory_order_relaxed);
        return (t >= h) ? (t - h) : 0;
    }

private:
    std::vector<T> buffer;

    // Cache-line aligned pointers (typically 64 bytes on modern CPUs) to prevent false sharing
    alignas(64) std::atomic<size_t> head;
    alignas(64) std::atomic<size_t> tail;

    // Pad at the end to prevent false sharing with adjacent data structures
    char padding[64 - sizeof(std::atomic<size_t>)];
};
