#include <windows.h>
#include <appmodel.h>
#include <shobjidl_core.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Services.Store.h>
#include <iostream>
#include <string_view>

using namespace winrt::Windows::Services::Store;

namespace {
enum class Result {
    noUpdate, available, installed, canceled, unavailable, lowBattery, wifiRequired, failed
};

const char* status(Result result) {
    switch (result) {
        case Result::noUpdate: return "no-update";
        case Result::available: return "available";
        case Result::installed: return "installed";
        case Result::canceled: return "canceled";
        case Result::unavailable: return "unavailable";
        case Result::lowBattery: return "low-battery";
        case Result::wifiRequired: return "wifi-required";
        default: return "failed";
    }
}

LRESULT CALLBACK windowProc(HWND window, UINT message, WPARAM wParam, LPARAM lParam) {
    if (message == WM_CLOSE) {
        PostQuitMessage(static_cast<int>(Result::canceled));
        return 0;
    }
    return DefWindowProcW(window, message, wParam, lParam);
}

HWND createUpdateWindow() {
    const auto instance = GetModuleHandleW(nullptr);
    WNDCLASSW windowClass{};
    windowClass.hInstance = instance;
    windowClass.lpfnWndProc = windowProc;
    windowClass.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
    windowClass.lpszClassName = L"BelieversSwordStoreUpdate";
    winrt::check_bool(RegisterClassW(&windowClass) != 0);

    HWND window = CreateWindowExW(WS_EX_TOOLWINDOW, windowClass.lpszClassName,
        L"Believers Sword update", WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU,
        CW_USEDEFAULT, CW_USEDEFAULT, 370, 114, nullptr, nullptr, instance, nullptr);
    winrt::check_pointer(window);
    CreateWindowExW(0, L"STATIC", L"Microsoft Store is handling the update.",
        WS_CHILD | WS_VISIBLE, 16, 19, 320, 32, window, nullptr, instance, nullptr);
    return window;
}

winrt::fire_and_forget update(bool install) {
    Result result = Result::failed;
    HWND owner = nullptr;
    try {
        owner = createUpdateWindow();
        auto context = StoreContext::GetDefault();
        winrt::check_hresult(context.as<IInitializeWithWindow>()->Initialize(owner));
        auto updates = co_await context.GetAppAndOptionalStorePackageUpdatesAsync();
        if (updates.Size() == 0) {
            result = Result::noUpdate;
        } else if (!install) {
            result = Result::available;
        } else {
            ShowWindow(owner, SW_SHOWNORMAL);
            auto operation = context.RequestDownloadAndInstallStorePackageUpdatesAsync(updates);
            const auto installResult = co_await operation;
            switch (installResult.OverallState()) {
                case StorePackageUpdateState::Completed: result = Result::installed; break;
                case StorePackageUpdateState::Canceled: result = Result::canceled; break;
                case StorePackageUpdateState::ErrorLowBattery: result = Result::lowBattery; break;
                case StorePackageUpdateState::ErrorWiFiRecommended:
                case StorePackageUpdateState::ErrorWiFiRequired: result = Result::wifiRequired; break;
                default: break;
            }
        }
    } catch (const winrt::hresult_error& error) {
        std::cerr << "StoreContext HRESULT 0x" << std::hex << static_cast<unsigned>(error.code().value) << '\n';
    } catch (...) {
        std::cerr << "Unexpected Store update error.\n";
    }
    if (owner) DestroyWindow(owner);
    PostQuitMessage(static_cast<int>(result));
}
}

int wmain(int argc, wchar_t** argv) {
    const std::wstring_view action = argc == 2 ? argv[1] : L"";
    if (action != L"check" && action != L"install") return 2;
    UINT32 length = 0;
    if (GetCurrentPackageFullName(&length, nullptr) != ERROR_INSUFFICIENT_BUFFER) {
        std::cout << status(Result::unavailable) << '\n';
        return 0;
    }

    winrt::init_apartment(winrt::apartment_type::single_threaded);
    MSG message{};
    PeekMessageW(&message, nullptr, 0, 0, PM_NOREMOVE);
    update(action == L"install");
    BOOL received;
    while ((received = GetMessageW(&message, nullptr, 0, 0)) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    const auto result = received == 0 ? static_cast<Result>(message.wParam) : Result::failed;
    std::cout << status(result) << '\n';
    return 0;
}
