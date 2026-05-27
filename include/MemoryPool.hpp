#pragma once
#include <vector>
#include <cstddef>
#include <stdexcept>
#include <new>

/**
 * @brief Zero-Allocation Fixed-Size Memory Pool.
 * Designed to eliminate OS memory allocation overheads (malloc/free) in latency-critical loops.
 * Allocates a large contiguous block of memory during initialization and manages chunks via a linked stack.
 */
template <typename T, size_t BlockCount = 8192>
class MemoryPool {
public:
    MemoryPool() {
        pool_memory = ::operator new(BlockCount * sizeof(Node));
        free_head = reinterpret_cast<Node*>(pool_memory);
        
        // Link all block nodes together in a free list stack
        Node* current = free_head;
        for (size_t i = 0; i < BlockCount - 1; ++i) {
            current->next = reinterpret_cast<Node*>(
                reinterpret_cast<char*>(pool_memory) + (i + 1) * sizeof(Node)
            );
            current = current->next;
        }
        current->next = nullptr;
    }

    ~MemoryPool() {
        ::operator delete(pool_memory);
    }

    /**
     * @brief Allocates memory for a block object. O(1) complexity.
     */
    T* allocate() {
        if (free_head == nullptr) {
            throw std::bad_alloc();
        }
        Node* allocated_node = free_head;
        free_head = free_head->next;
        return reinterpret_cast<T*>(&(allocated_node->storage));
    }

    /**
     * @brief Frees memory and returns it to the pool. O(1) complexity.
     */
    void deallocate(T* ptr) {
        if (ptr == nullptr) return;
        
        Node* returned_node = reinterpret_cast<Node*>(ptr);
        returned_node->next = free_head;
        free_head = returned_node;
    }

    /**
     * @brief Placement-new constructor wrapper.
     */
    template <typename... Args>
    T* construct(Args&&... args) {
        T* storage = allocate();
        return new (storage) T(std::forward<Args>(args)...);
    }

    /**
     * @brief Destructor wrapper.
     */
    void destroy(T* ptr) {
        if (ptr == nullptr) return;
        ptr->~T();
        deallocate(ptr);
    }

private:
    union Node {
        // Aligned memory slot representing object data
        typename std::aligned_storage<sizeof(T), alignof(T)>::type storage;
        Node* next;
    };

    void* pool_memory;
    Node* free_head;
};
