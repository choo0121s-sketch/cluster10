// CLUSTER 10 매장 알림 위젯 (Windows)
// - 항상 위, 작업표시줄 숨김, 포커스 빼앗지 않음(창을 띄울 때 focus=false, show 시 포커스 요청 없음)
// - 접힘/펼침은 화면(JS)이 사용자의 클릭에서만 set_mode를 호출 → 작업 영역 오른쪽 아래에 맞춰 크기·위치 변경
// - 트레이 메뉴: 위젯 보이기 / 종료. 중복 실행 방지. 윈도우 시작 시 자동 실행(사용자 계정 범위, 관리자 권한 불필요)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager, PhysicalPosition, PhysicalSize, WebviewWindow,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

const MARGIN: i32 = 8;

// 포커스를 빼앗지 않기 (Windows):
// - 접힘 상태에서는 WS_EX_NOACTIVATE → 알약을 클릭해도 작업 중인 창(엑셀 등)의 키보드 포커스가 그대로 유지
// - 펼침 상태에서만 활성화 허용(등록코드 입력 등). 접을 때 원래 쓰던 창으로 포커스를 돌려줌
#[cfg(windows)]
mod focus {
    use std::sync::atomic::{AtomicIsize, Ordering};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowLongPtrW, IsWindow, SetForegroundWindow, SetWindowLongPtrW, GWL_EXSTYLE,
        WS_EX_NOACTIVATE,
    };
    static PREV: AtomicIsize = AtomicIsize::new(0);
    type H = windows_sys::Win32::Foundation::HWND;
    fn h(w: &tauri::WebviewWindow) -> Option<H> {
        w.hwnd().ok().map(|x| x.0 as H)
    }
    pub fn no_activate(w: &tauri::WebviewWindow, on: bool) {
        if let Some(hw) = h(w) {
            unsafe {
                let ex = GetWindowLongPtrW(hw, GWL_EXSTYLE);
                let flag = WS_EX_NOACTIVATE as isize;
                let next = if on { ex | flag } else { ex & !flag };
                if next != ex {
                    SetWindowLongPtrW(hw, GWL_EXSTYLE, next);
                }
            }
        }
    }
    pub fn remember_foreground(w: &tauri::WebviewWindow) {
        if let Some(hw) = h(w) {
            let fg = unsafe { GetForegroundWindow() };
            if !fg.is_null() && fg != hw {
                PREV.store(fg as isize, Ordering::Relaxed);
            }
        }
    }
    pub fn give_back(w: &tauri::WebviewWindow) {
        if let Some(hw) = h(w) {
            let prev = PREV.load(Ordering::Relaxed) as H;
            unsafe {
                if GetForegroundWindow() == hw && !prev.is_null() && IsWindow(prev) != 0 {
                    SetForegroundWindow(prev);
                }
            }
        }
    }
}
#[cfg(not(windows))]
mod focus {
    pub fn no_activate(_: &tauri::WebviewWindow, _: bool) {}
    pub fn remember_foreground(_: &tauri::WebviewWindow) {}
    pub fn give_back(_: &tauri::WebviewWindow) {}
}

fn place(window: &WebviewWindow, width: u32, height: u32) -> Result<(), String> {
    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .or(window.primary_monitor().map_err(|e| e.to_string())?)
        .ok_or("모니터를 찾지 못했습니다")?;
    let scale = monitor.scale_factor();
    let area = monitor.work_area(); // 작업표시줄을 뺀 영역
    let max_h = area.size.height.saturating_sub((MARGIN * 2) as u32);
    let w = ((width as f64) * scale).round() as u32;
    let h = (((height as f64) * scale).round() as u32).min(max_h);
    window.set_size(PhysicalSize::new(w, h)).map_err(|e| e.to_string())?;
    let x = area.position.x + area.size.width as i32 - w as i32 - MARGIN;
    let y = area.position.y + area.size.height as i32 - h as i32 - MARGIN;
    window.set_position(PhysicalPosition::new(x, y)).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_mode(window: WebviewWindow, mode: String, width: u32, height: u32) -> Result<(), String> {
    if mode != "collapsed" && mode != "expanded" {
        return Err("알 수 없는 모드".into());
    }
    let width = width.clamp(120, 420);
    let height = height.clamp(48, 640);
    if mode == "expanded" {
        focus::remember_foreground(&window);
        focus::no_activate(&window, false);
    }
    place(&window, width, height)?;
    window.set_always_on_top(true).map_err(|e| e.to_string())?;
    if mode == "collapsed" {
        focus::no_activate(&window, true);
        focus::give_back(&window);
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // 이미 실행 중이면 아무것도 하지 않음(포커스 이동 없음)
            let _ = app;
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![set_mode])
        .setup(|app| {
            // 첫 실행 때 자동 실행 등록(HKCU Run 키: 관리자 권한 불필요). 사용자가 끄면 다시 켜지 않도록 표식 파일 사용.
            let flag = app.path().app_config_dir()?.join("autostart-set");
            if !flag.exists() {
                let _ = app.autolaunch().enable();
                std::fs::create_dir_all(flag.parent().unwrap()).ok();
                std::fs::write(&flag, b"1").ok();
            }
            let show = MenuItem::with_id(app, "show", "위젯 보이기", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("CLUSTER 10 매장 알림")
                .menu(&menu)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            if let Some(w) = app.get_webview_window("main") {
                // 창은 설정에서 visible=true, focus=false 로 '활성화 없이' 표시됨. show()를 다시 부르지 않는다(부르면 활성화됨).
                focus::no_activate(&w, true);
                place(&w, 240, 68).ok();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("위젯을 시작하지 못했습니다");
}
