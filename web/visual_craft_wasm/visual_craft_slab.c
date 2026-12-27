// SPDX-License-Identifier: MIT
#include <stdint.h>

// 540 * 960 * 4 = 2,073,600 bytes (supports all 15 studies at crisp high-DPI).
static uint8_t g_vc_fb[540u * 960u * 4u] __attribute__((aligned(16)));
// 368,640 px * 4 = 1,474,560 bytes (supports up to 640x576, 512x720, 480x768, 450x600).
static uint8_t g_vc_ref[368640u * 4u] __attribute__((aligned(16)));
static uint8_t g_vc_diff[368640u * 4u] __attribute__((aligned(16)));
static float g_vc_metrics[12] __attribute__((aligned(16)));
static float g_vc_gpu_u[16] __attribute__((aligned(16)));
// Packed 256x4 RGBA8 optical LUT (CIE spectral, Planckian blackbody, thin-film, AgX inverse).
static uint8_t g_vc_optical_lut[256u * 4u * 4u] __attribute__((aligned(16)));
// Tileable 64x64 RGBA8 blue-noise mask.
static uint8_t g_vc_blue_noise[64u * 64u * 4u] __attribute__((aligned(16)));

uint32_t vc_fb_addr(void) { return (uint32_t)(uintptr_t)g_vc_fb; }
uint32_t vc_ref_addr(void) { return (uint32_t)(uintptr_t)g_vc_ref; }
uint32_t vc_diff_addr(void) { return (uint32_t)(uintptr_t)g_vc_diff; }
uint32_t vc_metrics_addr(void) { return (uint32_t)(uintptr_t)g_vc_metrics; }
uint32_t vc_gpu_uniforms_addr(void) { return (uint32_t)(uintptr_t)g_vc_gpu_u; }
uint32_t vc_optical_lut_addr(void) { return (uint32_t)(uintptr_t)g_vc_optical_lut; }
uint32_t vc_blue_noise_addr(void) { return (uint32_t)(uintptr_t)g_vc_blue_noise; }
