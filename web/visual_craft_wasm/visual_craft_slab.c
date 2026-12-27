// SPDX-License-Identifier: MIT
#include <stdint.h>

// 540 * 960 * 4 = 2,073,600 bytes (supports all 3 studies at crisp high-DPI).
static uint8_t g_vc_fb[540u * 960u * 4u] __attribute__((aligned(16)));
// 360 * 640 * 4 = 921,600 bytes (reference and 2.4x amplified diff heatmap).
static uint8_t g_vc_ref[360u * 640u * 4u] __attribute__((aligned(16)));
static uint8_t g_vc_diff[360u * 640u * 4u] __attribute__((aligned(16)));
static float g_vc_metrics[12] __attribute__((aligned(16)));
static float g_vc_gpu_u[16] __attribute__((aligned(16)));

uint32_t vc_fb_addr(void) { return (uint32_t)(uintptr_t)g_vc_fb; }
uint32_t vc_ref_addr(void) { return (uint32_t)(uintptr_t)g_vc_ref; }
uint32_t vc_diff_addr(void) { return (uint32_t)(uintptr_t)g_vc_diff; }
uint32_t vc_metrics_addr(void) { return (uint32_t)(uintptr_t)g_vc_metrics; }
uint32_t vc_gpu_uniforms_addr(void) { return (uint32_t)(uintptr_t)g_vc_gpu_u; }
