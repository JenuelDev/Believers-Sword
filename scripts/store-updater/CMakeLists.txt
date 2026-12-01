cmake_minimum_required(VERSION 3.20)
project(BelieversSwordStoreUpdater LANGUAGES CXX)

add_executable(store-updater main.cpp)
target_compile_features(store-updater PRIVATE cxx_std_20)
target_compile_definitions(store-updater PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
set_property(TARGET store-updater PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
target_link_libraries(store-updater PRIVATE windowsapp user32)

get_filename_component(windows_kits "[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows Kits\\Installed Roots;KitsRoot10]" ABSOLUTE)
target_include_directories(store-updater SYSTEM PRIVATE "${windows_kits}/Include/${CMAKE_VS_WINDOWS_TARGET_PLATFORM_VERSION}/cppwinrt")
