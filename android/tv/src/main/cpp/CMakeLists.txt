# The glue between the app and nodejs-mobile's libnode.so (tivibro_node.cpp).  NODE_DIR comes from build.gradle.kts.
cmake_minimum_required(VERSION 3.22.1)
project(tivibro_node)

add_library(tivibro_node SHARED tivibro_node.cpp)
target_include_directories(tivibro_node PRIVATE ${NODE_DIR}/include/node)

add_library(libnode SHARED IMPORTED)
set_target_properties(libnode PROPERTIES IMPORTED_LOCATION ${NODE_DIR}/bin/${ANDROID_ABI}/libnode.so)

find_library(log-lib log)
target_link_libraries(tivibro_node libnode ${log-lib})
