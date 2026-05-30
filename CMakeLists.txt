cmake_minimum_required(VERSION 3.12)
project(SubMicrosecondLOBEngine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Enable compiler optimizations for ultra-low latency execution
if(MSVC)
    add_compile_options(/O2 /Oi /Ot /std:c++20)
else()
    add_compile_options(-O3 -march=native -pthread -flto)
endif()

# Include directories
include_directories(include)

# Define executable and sources
add_executable(lob_engine 
    src/main.cpp 
    src/OrderBook.cpp
)

# Threading support
find_package(Threads REQUIRED)
target_link_libraries(lob_engine PRIVATE Threads::Threads)

# Standard CTest unit testing framework integration
enable_testing()

add_executable(lob_test 
    tests/test_lob.cpp
    src/OrderBook.cpp
)
target_link_libraries(lob_test PRIVATE Threads::Threads)

add_test(NAME LOBEngineUnitTests COMMAND lob_test)

