/* MIT License - GPUI Host Interop Bridge Contract (bm_gpui_bridge, ABI v6) */
#ifndef BM_GPUI_BRIDGE_H
#define BM_GPUI_BRIDGE_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define BM_GPUI_BRIDGE_ABI_VERSION 6u

#define BM_GPUI_MAX_PANEL_SLOTS      32u
#define BM_GPUI_MAX_PANEL_DIM        4096u
#define BM_GPUI_SWAPCHAIN_SLOT_COUNT 3u
#define BM_GPUI_NO_ACTIVE_SLOT       0xffffffffu
#define BM_GPUI_MAX_CMD_TEXT_BYTES   4096u

#define BM_GPUI_THEME_OBSIDIAN       0u
#define BM_GPUI_THEME_PAPER_LIGHT    1u
#define BM_GPUI_THEME_HIGH_CONTRAST  2u
#define BM_GPUI_THEME_INDUSTRIAL     3u

#define BM_GPUI_POST_INDUSTRIAL_ACCENT_RGBA  0xff713dffu
#define BM_GPUI_POST_INDUSTRIAL_CANVAS_RGBA  0x050607ffu
#define BM_GPUI_POST_INDUSTRIAL_SURFACE_RGBA 0x0e1012ffu
#define BM_GPUI_POST_INDUSTRIAL_INK_RGBA     0xf3f2ebffu

#define BM_GPUI_MOD_SHIFT 1u
#define BM_GPUI_MOD_CTRL  2u
#define BM_GPUI_MOD_ALT   4u
#define BM_GPUI_MOD_META  8u

#define BM_GPUI_OK                   0
#define BM_GPUI_ERR_INVALID_SLOT    -1
#define BM_GPUI_ERR_INVALID_STATE   -2
#define BM_GPUI_ERR_INVALID_DIMS    -3
#define BM_GPUI_ERR_INVALID_SCALE   -4
#define BM_GPUI_ERR_FENCE_ORDER     -5
#define BM_GPUI_ERR_RING_FULL       -6
#define BM_GPUI_ERR_NO_READY_SLOT   -7
#define BM_GPUI_ERR_TEXT_TOO_LONG   -8
#define BM_GPUI_ERR_NULL_OUT         -9
#define BM_GPUI_ERR_TABLE_FULL       -10
#define BM_GPUI_ERR_DUPLICATE_PANEL  -11
#define BM_GPUI_ERR_PANEL_NOT_FOUND  -12
#define BM_GPUI_ERR_INVALID_FORMAT   -13
#define BM_GPUI_ERR_INVALID_SOURCE   -14
#define BM_GPUI_ERR_INVALID_IOSURFACE -15
#define BM_GPUI_ERR_INVALID_DPR      -16
#define BM_GPUI_ERR_INVALID_EVENT_KIND -17
#define BM_GPUI_ERR_INVALID_PANEL_ID -18

typedef enum BmGpuiSlotState {
    BM_GPUI_SLOT_FREE       = 0u,
    BM_GPUI_SLOT_RENDERING  = 1u,
    BM_GPUI_SLOT_READY      = 2u,
    BM_GPUI_SLOT_PRESENTING = 3u
} BmGpuiSlotState;

typedef enum BmGpuiInputEventKind {
    BM_GPUI_INPUT_POINTER_MOVE = 0u,
    BM_GPUI_INPUT_POINTER_DOWN = 1u,
    BM_GPUI_INPUT_POINTER_UP   = 2u,
    BM_GPUI_INPUT_SCROLL       = 3u,
    BM_GPUI_INPUT_KEY_DOWN     = 4u,
    BM_GPUI_INPUT_KEY_UP       = 5u,
    BM_GPUI_INPUT_TEXT_INPUT   = 6u,
    BM_GPUI_INPUT_RESIZE       = 7u,
    BM_GPUI_INPUT_FOCUS_GAIN   = 8u,
    BM_GPUI_INPUT_FOCUS_LOSS   = 9u
} BmGpuiInputEventKind;

typedef enum BmGpuiCommandKind {
    BM_GPUI_CMD_INVALIDATE    = 0u,
    BM_GPUI_CMD_SET_CURSOR    = 1u,
    BM_GPUI_CMD_REQUEST_FOCUS = 2u,
    BM_GPUI_CMD_EMIT_SIGNAL   = 3u,
    BM_GPUI_CMD_OPEN_OVERLAY  = 4u,
    BM_GPUI_CMD_COPY_TEXT     = 5u,
    BM_GPUI_CMD_ANNOUNCE      = 6u
} BmGpuiCommandKind;

typedef enum BmPanelFormat {
    BM_GPUI_PANEL_FMT_BGRA8 = 0u,
    BM_GPUI_PANEL_FMT_RGBA8 = 1u,
    BM_GPUI_PANEL_FMT_NV12  = 2u
} BmPanelFormat;

typedef enum BmPanelSourceKind {
    BM_GPUI_PANEL_SRC_EXTERNAL_BYTES      = 0u,
    BM_GPUI_PANEL_SRC_IOSURFACE_ID        = 1u,
    BM_GPUI_PANEL_SRC_EXTERNAL_TEX_HANDLE = 2u
} BmPanelSourceKind;

typedef enum BmPanelSlotState {
    BM_GPUI_PANEL_EMPTY      = 0u,
    BM_GPUI_PANEL_REGISTERED = 1u,
    BM_GPUI_PANEL_RENDERING  = 2u,
    BM_GPUI_PANEL_READY      = 3u,
    BM_GPUI_PANEL_LOST       = 4u
} BmPanelSlotState;

typedef enum BmSpatialRayEventKind {
    BM_GPUI_RAY_EVENT_HOVER  = 0u,
    BM_GPUI_RAY_EVENT_DOWN   = 1u,
    BM_GPUI_RAY_EVENT_UP     = 2u,
    BM_GPUI_RAY_EVENT_SCROLL = 3u,
    BM_GPUI_RAY_EVENT_KEY    = 4u,
    BM_GPUI_RAY_EVENT_TEXT   = 5u
} BmSpatialRayEventKind;

typedef struct BmGpuiSwapSlot {
    uint32_t index;
    uint32_t state;
    uint64_t fence_val;
    uint32_t width;
    uint32_t height;
    uint32_t scale_x100;
    uint32_t reserved;
    uint64_t handle_id;
    uint64_t frame_id;
    uint64_t timestamp_us;
} BmGpuiSwapSlot;

typedef struct BmGpuiInputEvent {
    uint32_t kind;
    uint32_t mods;
    uint64_t seq;
    uint64_t ts_us;
    float    x;
    float    y;
    float    dx;
    float    dy;
    uint32_t key_code;
    uint32_t reserved;
} BmGpuiInputEvent;

typedef struct BmGpuiCommand {
    uint32_t kind;
    uint32_t code;
    uint64_t seq;
    uint64_t target_id;
    float    value_f32;
    uint32_t text_len;
    const uint8_t *text_ptr;
} BmGpuiCommand;

typedef struct BmGpuiRingHeader {
    uint64_t capacity;
    uint64_t mask;
    uint64_t head;
    uint64_t tail;
    uint64_t dropped;
} BmGpuiRingHeader;

typedef struct BmGpuiThemeSync {
    uint32_t theme_id;
    uint32_t edge_style;
    uint8_t  reduced_motion;
    uint8_t  reserved[3];
    uint32_t dpi_scale_x100;
    uint32_t accent_rgba;
    uint32_t canvas_rgba;
    uint32_t surface_rgba;
    uint32_t ink_rgba;
} BmGpuiThemeSync;

typedef struct BmGpuiHealthStats {
    uint64_t frames_acquired;
    uint64_t frames_presented;
    uint64_t frames_dropped;
    uint64_t input_events;
    uint64_t input_dropped;
    uint64_t commands_sent;
    uint64_t last_fence;
    uint32_t active_slot;
    uint32_t reserved;
} BmGpuiHealthStats;

typedef struct BmPanelSlotDesc {
    uint32_t panel_id;
    uint32_t width;
    uint32_t height;
    float    dpr;
    uint32_t format;
    uint32_t source_kind;
    uint32_t iosurface_id;
    uint32_t y_flipped;
    uint32_t flags;
} BmPanelSlotDesc;

typedef struct BmPanelSlotInfo {
    BmPanelSlotDesc desc;
    uint32_t        state;
    uint32_t        dirty;
    uint32_t        reserved;
    uint64_t        frame_seq;
    uint64_t        fence_val;
    uint64_t        external_handle;
} BmPanelSlotInfo;

typedef struct BmSpatialRayEvent {
    uint64_t seq;
    uint32_t panel_id;
    float    ray_origin[3];
    float    ray_dir[3];
    float    hit_u;
    float    hit_v;
    uint32_t event_kind;
    uint32_t button_or_key;
    uint32_t mods;
    float    dx;
    float    dy;
} BmSpatialRayEvent;

typedef struct BmSpatialIntentHeader {
    uint64_t       seq;
    uint32_t       source_panel;
    uint32_t       target_panel;
    uint32_t       kind;
    uint32_t       priority;
    uint32_t       entity_id_len;
    uint32_t       reserved;
    const uint8_t *entity_id_ptr;
} BmSpatialIntentHeader;

#if defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(BmGpuiSwapSlot) == 56, "BmGpuiSwapSlot size must be 56 bytes");
_Static_assert(offsetof(BmGpuiSwapSlot, index) == 0, "index offset");
_Static_assert(offsetof(BmGpuiSwapSlot, state) == 4, "state offset");
_Static_assert(offsetof(BmGpuiSwapSlot, fence_val) == 8, "fence_val offset");
_Static_assert(offsetof(BmGpuiSwapSlot, width) == 16, "width offset");
_Static_assert(offsetof(BmGpuiSwapSlot, height) == 20, "height offset");
_Static_assert(offsetof(BmGpuiSwapSlot, scale_x100) == 24, "scale_x100 offset");
_Static_assert(offsetof(BmGpuiSwapSlot, handle_id) == 32, "handle_id offset");
_Static_assert(offsetof(BmGpuiSwapSlot, frame_id) == 40, "frame_id offset");
_Static_assert(offsetof(BmGpuiSwapSlot, timestamp_us) == 48, "timestamp_us offset");

_Static_assert(sizeof(BmGpuiInputEvent) == 48, "BmGpuiInputEvent size must be 48 bytes");
_Static_assert(offsetof(BmGpuiInputEvent, kind) == 0, "kind offset");
_Static_assert(offsetof(BmGpuiInputEvent, mods) == 4, "mods offset");
_Static_assert(offsetof(BmGpuiInputEvent, seq) == 8, "seq offset");
_Static_assert(offsetof(BmGpuiInputEvent, ts_us) == 16, "ts_us offset");
_Static_assert(offsetof(BmGpuiInputEvent, x) == 24, "x offset");
_Static_assert(offsetof(BmGpuiInputEvent, y) == 28, "y offset");
_Static_assert(offsetof(BmGpuiInputEvent, dx) == 32, "dx offset");
_Static_assert(offsetof(BmGpuiInputEvent, dy) == 36, "dy offset");
_Static_assert(offsetof(BmGpuiInputEvent, key_code) == 40, "key_code offset");

_Static_assert(sizeof(BmGpuiCommand) == 40, "BmGpuiCommand size must be 40 bytes");
_Static_assert(offsetof(BmGpuiCommand, kind) == 0, "kind offset");
_Static_assert(offsetof(BmGpuiCommand, code) == 4, "code offset");
_Static_assert(offsetof(BmGpuiCommand, seq) == 8, "seq offset");
_Static_assert(offsetof(BmGpuiCommand, target_id) == 16, "target_id offset");
_Static_assert(offsetof(BmGpuiCommand, value_f32) == 24, "value_f32 offset");
_Static_assert(offsetof(BmGpuiCommand, text_len) == 28, "text_len offset");
_Static_assert(offsetof(BmGpuiCommand, text_ptr) == 32, "text_ptr offset");

_Static_assert(sizeof(BmGpuiRingHeader) == 40, "BmGpuiRingHeader size must be 40 bytes");
_Static_assert(sizeof(BmGpuiThemeSync) == 32, "BmGpuiThemeSync size must be 32 bytes");
_Static_assert(offsetof(BmGpuiThemeSync, theme_id) == 0, "theme_id offset");
_Static_assert(offsetof(BmGpuiThemeSync, edge_style) == 4, "edge_style offset");
_Static_assert(offsetof(BmGpuiThemeSync, reduced_motion) == 8, "reduced_motion offset");
_Static_assert(offsetof(BmGpuiThemeSync, dpi_scale_x100) == 12, "dpi_scale_x100 offset");
_Static_assert(offsetof(BmGpuiThemeSync, accent_rgba) == 16, "accent_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, canvas_rgba) == 20, "canvas_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, surface_rgba) == 24, "surface_rgba offset");
_Static_assert(offsetof(BmGpuiThemeSync, ink_rgba) == 28, "ink_rgba offset");

_Static_assert(sizeof(BmGpuiHealthStats) == 64, "BmGpuiHealthStats size must be 64 bytes");
_Static_assert(offsetof(BmGpuiHealthStats, last_fence) == 48, "last_fence offset");
_Static_assert(offsetof(BmGpuiHealthStats, active_slot) == 56, "active_slot offset");

_Static_assert(sizeof(BmPanelSlotDesc) == 36, "BmPanelSlotDesc size must be 36 bytes");
_Static_assert(offsetof(BmPanelSlotDesc, panel_id) == 0, "panel_id offset");
_Static_assert(offsetof(BmPanelSlotDesc, width) == 4, "width offset");
_Static_assert(offsetof(BmPanelSlotDesc, height) == 8, "height offset");
_Static_assert(offsetof(BmPanelSlotDesc, dpr) == 12, "dpr offset");
_Static_assert(offsetof(BmPanelSlotDesc, format) == 16, "format offset");
_Static_assert(offsetof(BmPanelSlotDesc, source_kind) == 20, "source_kind offset");
_Static_assert(offsetof(BmPanelSlotDesc, iosurface_id) == 24, "iosurface_id offset");
_Static_assert(offsetof(BmPanelSlotDesc, y_flipped) == 28, "y_flipped offset");
_Static_assert(offsetof(BmPanelSlotDesc, flags) == 32, "flags offset");

_Static_assert(sizeof(BmPanelSlotInfo) == 72, "BmPanelSlotInfo size must be 72 bytes");
_Static_assert(offsetof(BmPanelSlotInfo, desc) == 0, "desc offset");
_Static_assert(offsetof(BmPanelSlotInfo, state) == 36, "state offset");
_Static_assert(offsetof(BmPanelSlotInfo, dirty) == 40, "dirty offset");
_Static_assert(offsetof(BmPanelSlotInfo, frame_seq) == 48, "frame_seq offset");
_Static_assert(offsetof(BmPanelSlotInfo, fence_val) == 56, "fence_val offset");
_Static_assert(offsetof(BmPanelSlotInfo, external_handle) == 64, "external_handle offset");

_Static_assert(sizeof(BmSpatialRayEvent) == 64, "BmSpatialRayEvent size must be 64 bytes");
_Static_assert(offsetof(BmSpatialRayEvent, seq) == 0, "seq offset");
_Static_assert(offsetof(BmSpatialRayEvent, panel_id) == 8, "panel_id offset");
_Static_assert(offsetof(BmSpatialRayEvent, ray_origin) == 12, "ray_origin offset");
_Static_assert(offsetof(BmSpatialRayEvent, ray_dir) == 24, "ray_dir offset");
_Static_assert(offsetof(BmSpatialRayEvent, hit_u) == 36, "hit_u offset");
_Static_assert(offsetof(BmSpatialRayEvent, hit_v) == 40, "hit_v offset");
_Static_assert(offsetof(BmSpatialRayEvent, event_kind) == 44, "event_kind offset");
_Static_assert(offsetof(BmSpatialRayEvent, button_or_key) == 48, "button_or_key offset");
_Static_assert(offsetof(BmSpatialRayEvent, mods) == 52, "mods offset");
_Static_assert(offsetof(BmSpatialRayEvent, dx) == 56, "dx offset");
_Static_assert(offsetof(BmSpatialRayEvent, dy) == 60, "dy offset");

_Static_assert(sizeof(BmSpatialIntentHeader) == 40, "BmSpatialIntentHeader size must be 40 bytes");
_Static_assert(offsetof(BmSpatialIntentHeader, seq) == 0, "seq offset");
_Static_assert(offsetof(BmSpatialIntentHeader, source_panel) == 8, "source_panel offset");
_Static_assert(offsetof(BmSpatialIntentHeader, target_panel) == 12, "target_panel offset");
_Static_assert(offsetof(BmSpatialIntentHeader, kind) == 16, "kind offset");
_Static_assert(offsetof(BmSpatialIntentHeader, priority) == 20, "priority offset");
_Static_assert(offsetof(BmSpatialIntentHeader, entity_id_len) == 24, "entity_id_len offset");
_Static_assert(offsetof(BmSpatialIntentHeader, reserved) == 28, "reserved offset");
_Static_assert(offsetof(BmSpatialIntentHeader, entity_id_ptr) == 32, "entity_id_ptr offset");
#endif

uint32_t bm_gpui_bridge_abi_version(void);
uint64_t bm_gpui_bridge_create(uint64_t input_cap_pow2, uint64_t cmd_cap_pow2);
int32_t  bm_gpui_bridge_destroy(uint64_t handle);
int32_t  bm_gpui_bridge_begin_frame(uint64_t handle, uint32_t width, uint32_t height, uint32_t scale_x100, uint64_t handle_id, uint64_t timestamp_us, uint32_t *out_slot);
int32_t  bm_gpui_bridge_finish_frame(uint64_t handle, uint32_t slot_idx, uint64_t fence_val);
int32_t  bm_gpui_bridge_acquire_present(uint64_t handle, BmGpuiSwapSlot *out_slot);
int32_t  bm_gpui_bridge_release_present(uint64_t handle, uint32_t slot_idx);
int32_t  bm_gpui_bridge_push_input(uint64_t handle, const BmGpuiInputEvent *ev);
int32_t  bm_gpui_bridge_pop_command(uint64_t handle, BmGpuiCommand *out_cmd);
int32_t  bm_gpui_bridge_sync_theme(uint64_t handle, const BmGpuiThemeSync *theme, uint64_t *out_epoch);
int32_t  bm_gpui_bridge_health_stats(uint64_t handle, BmGpuiHealthStats *out_stats);
int32_t  bm_gpui_bridge_snapshot_json(uint64_t handle, uint8_t *out_buf, uint32_t out_cap, uint32_t *out_len);

int32_t  bm_gpui_bridge_panel_register(uint64_t handle, const BmPanelSlotDesc *desc, uint32_t *out_slot);
int32_t  bm_gpui_bridge_panel_attach_iosurface(uint64_t handle, uint32_t panel_id, uint32_t iosurface_id);
int32_t  bm_gpui_bridge_panel_mark_dirty(uint64_t handle, uint32_t panel_id);
int32_t  bm_gpui_bridge_panel_begin_render(uint64_t handle, uint32_t panel_id, uint32_t *out_slot);
int32_t  bm_gpui_bridge_panel_commit_frame(uint64_t handle, uint32_t panel_id, uint64_t fence_val, uint64_t *out_frame_seq);
int32_t  bm_gpui_bridge_panel_mark_lost(uint64_t handle, uint32_t panel_id);
int32_t  bm_gpui_bridge_panel_release(uint64_t handle, uint32_t panel_id);
int32_t  bm_gpui_bridge_panel_get(uint64_t handle, uint32_t panel_id, BmPanelSlotInfo *out_info);
int32_t  bm_gpui_bridge_push_ray(uint64_t handle, const BmSpatialRayEvent *ev);
int32_t  bm_gpui_bridge_pop_ray(uint64_t handle, BmSpatialRayEvent *out_ev);
int32_t  bm_gpui_bridge_push_intent(uint64_t handle, const BmSpatialIntentHeader *intent);
int32_t  bm_gpui_bridge_pop_intent(uint64_t handle, BmSpatialIntentHeader *out_intent);

#ifdef __cplusplus
}
#endif

#endif /* BM_GPUI_BRIDGE_H */
