// SPDX-License-Identifier: MIT
#include <stdint.h>

// 556 * 4 = 2224 bytes; reserve 4096 bytes for aligned deterministic state slot.
static uint32_t g_sc_state[1024] __attribute__((aligned(16)));
static uint8_t g_sc_in[4096] __attribute__((aligned(16)));
static uint8_t g_sc_out[32768] __attribute__((aligned(16)));

uint32_t sc_state_addr(void) { return (uint32_t)(uintptr_t)g_sc_state; }
uint32_t sc_state_words_cap(void) { return 1024u; }
uint32_t sc_in_addr(void) { return (uint32_t)(uintptr_t)g_sc_in; }
uint32_t sc_in_cap_bytes(void) { return 4096u; }
uint32_t sc_out_addr(void) { return (uint32_t)(uintptr_t)g_sc_out; }
uint32_t sc_out_cap_bytes(void) { return 32768u; }
