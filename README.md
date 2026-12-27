<div align="center">

# BloodMagic

**Build interfaces, instruments and worlds in [Blood](https://github.com/anomalyco/blood).**

436 libraries for UI, graphics, audio, maps and science.<br>
Native on macOS with Metal. Small WebAssembly modules in the browser.

[**Playground**](https://voidfab.github.io/bloodmagic/) · [Storybook](https://voidfab.github.io/bloodmagic/storybook/) · [API reference](https://voidfab.github.io/bloodmagic/api/) · [Guides](https://voidfab.github.io/bloodmagic/guides/)

</div>

| | |
| :---: | :---: |
| [![Weather radar volume drawn as a 3D point field](docs/web_signals_studio/cover.png)](https://voidfab.github.io/bloodmagic/web_signals_studio/)<br>**Field Signals** · slice weather radar | [![Building network traced through an exploded wireframe](docs/web_field_studies/cover.png)](https://voidfab.github.io/bloodmagic/web_field_studies/)<br>**Field Studies** · trace a building network |
| [![Six-storey building with layer and device panels](docs/web_layer_inspector/cover.png)](https://voidfab.github.io/bloodmagic/web_layer_inspector/)<br>**Layer Inspector** · isolate a floor | [![Mount St. Helens trails with an elevation profile](docs/web_trail_inspector/cover.png)](https://voidfab.github.io/bloodmagic/web_trail_inspector/)<br>**Trail Survey** · measure a climb |

Select a picture to open it. There's nothing to install.

> [!NOTE]
> Blood is pre-alpha and changes often. This repo pins **Blood 0.0.24**. Its cryptography is unaudited, and so are the crypto packages here. Don't use them to protect real data.

## Pick your path

| I want to… | Go to |
| --- | --- |
| See what it can do | [Live studios](#live-studios) |
| Run it on my Mac | [Quick start](#quick-start) |
| Start my own app | [Project generator](tools/bm_cli_scaffold/README.md) |
| Find a package | [Package catalog](#package-catalog) |
| Put a Blood surface in a Rust app | [GPUI guide](docs/guides/gpui-embedding.md) |
| Ship to the browser | [WebAssembly guide](docs/guides/zero-import-wasm.md) |
| Work on BloodMagic | [Contributing](#contributing) |

## Quick start

You need an Apple silicon Mac with macOS 15 or later, the Xcode command line tools and [Blood 0.0.24](https://github.com/anomalyco/blood#get-started).

```sh
git clone https://github.com/voidfab/bloodmagic && cd bloodmagic
export PATH="$HOME/.blood/bin:$PATH"

blood run chart_studio.main
```

Swap `chart_studio` for any name under [Native examples](#native-examples). To browse the web studios from your checkout instead:

```sh
python3 -m http.server 8080 --directory docs
```

Then open `http://localhost:8080`.

## A taste of the code

Signals recompute only what changed, in dependency order:

```blood
test "total follows its inputs" {
    let g = bm_signals.ReactiveGraph.new()
    let price = g.create_signal(40)?
    let tax = g.create_signal(2)?
    let total = g.create_derived_sum(price.raw, tax.raw)?

    let _ = g.set_signal(price, 100)
    let _ = g.flush()
    assert g.get_derived(total) == 102
}
```

## What makes it different

- **Logic is separate from drawing.** Most libraries declare `caps: []`, so they can't open files, sockets or clocks themselves. You can test them without a window and run them natively or in the browser.
- **One language on both sides.** Shared studios such as Field Studies use the same Blood code for the native window and the web page.
- **Small browser modules.** The typical studio is about 27 KB of WebAssembly. Studios that carry fonts and field data are larger.
- **One shader source.** Core UI shaders are written once in WGSL and [compiled for Metal, SPIR-V and HLSL](docs/guides/single-source-wgsl-bnaga.md).
- **A consistent look.** Six themes and [square, chamfered or rounded edges](docs/guides/industrial-components.md), with reduced-motion support.

Need live sockets, cameras, MIDI or databases? Those adapters live in the companion repo, [bloodstream](https://github.com/voidfab/bloodstream).

## Live studios

96 studios run in the browser.

| Theme | Studios |
| --- | --- |
| **Maps, field work and engineering** | [Field Signals](https://voidfab.github.io/bloodmagic/web_signals_studio/) · [Field Studies](https://voidfab.github.io/bloodmagic/web_field_studies/) · [Layer Inspector](https://voidfab.github.io/bloodmagic/web_layer_inspector/) · [Trail Survey](https://voidfab.github.io/bloodmagic/web_trail_inspector/) · [Cloud Section](https://voidfab.github.io/bloodmagic/web_cloud_inspector/) · [Map Atlas Studio](https://voidfab.github.io/bloodmagic/web_map_studio/) · [Blueprint Studio](https://voidfab.github.io/bloodmagic/web_blueprint_studio/) · [Survey History](https://voidfab.github.io/bloodmagic/web_history_studio/) · [Interchange](https://voidfab.github.io/bloodmagic/web_interchange_studio/) · [Project Workspace](https://voidfab.github.io/bloodmagic/web_project_studio/) · [Schematic Studio](https://voidfab.github.io/bloodmagic/web_schematic_studio/) · [Strata Studio](https://voidfab.github.io/bloodmagic/web_strata_studio/) · [Spatial Console](https://voidfab.github.io/bloodmagic/web_spatial_console/) |
| **Interface components** | [Prism Canvas](https://voidfab.github.io/bloodmagic/web_prism_canvas/) · [Canvas Pro](https://voidfab.github.io/bloodmagic/web_canvas_pro/) · [NodeGraph Studio](https://voidfab.github.io/bloodmagic/web_nodegraph_studio/) · [Chart Studio](https://voidfab.github.io/bloodmagic/web_chart_studio/) · [Code Canvas](https://voidfab.github.io/bloodmagic/web_code_canvas/) · [DataGrid Studio](https://voidfab.github.io/bloodmagic/web_datagrid_studio/) · [Tree Studio](https://voidfab.github.io/bloodmagic/web_tree_studio/) · [Dock Studio](https://voidfab.github.io/bloodmagic/web_dock_studio/) · [Form Studio](https://voidfab.github.io/bloodmagic/web_form_studio/) · [Overlay Studio](https://voidfab.github.io/bloodmagic/web_overlay_studio/) · [Toast & Sheet Studio](https://voidfab.github.io/bloodmagic/web_toast_studio/) · [Timeline Studio](https://voidfab.github.io/bloodmagic/web_timeline_studio/) · [Markdown Studio](https://voidfab.github.io/bloodmagic/web_markdown_studio/) · [Collab Studio](https://voidfab.github.io/bloodmagic/web_collab_studio/) · [DevTools Studio](https://voidfab.github.io/bloodmagic/web_devtools_studio/) · [Effects Studio](https://voidfab.github.io/bloodmagic/web_effects_studio/) · [Agent Driver Studio](https://voidfab.github.io/bloodmagic/web_agent_driver/) · [GPUI Agent Studio](https://voidfab.github.io/bloodmagic/web_gpui_agent/) |
| **Graphics and motion** | [Visual Craft Studio](https://voidfab.github.io/bloodmagic/web_visual_craft/) · [Optics Glass](https://voidfab.github.io/bloodmagic/web_optics_glass/) · [Vector Studio](https://voidfab.github.io/bloodmagic/web_vector_studio/) · [Materials & VFX Studio](https://voidfab.github.io/bloodmagic/web_vfx_icons/) · [Fluid + SDF Studio](https://voidfab.github.io/bloodmagic/web_fluid_sdf/) · [Fluid & Sheet Studio](https://voidfab.github.io/bloodmagic/web_fluid_sheet/) · [Ocean & Volumetric Studio](https://voidfab.github.io/bloodmagic/web_ocean_vol/) · [Atmos & Cmd Studio](https://voidfab.github.io/bloodmagic/web_atmos_cmd/) · [Terrain & Audio Studio](https://voidfab.github.io/bloodmagic/web_terrain_audio/) · [Avatar & Voxel GI Studio](https://voidfab.github.io/bloodmagic/web_avatar_voxel/) · [Strand & HSM Studio](https://voidfab.github.io/bloodmagic/web_strand_hsm/) · [Shadow & MIDI Studio](https://voidfab.github.io/bloodmagic/web_shadow_midi/) · [Probe & Graph Studio](https://voidfab.github.io/bloodmagic/web_probe_graph/) · [CSG & NavMesh Studio](https://voidfab.github.io/bloodmagic/web_csg_nav/) · [Cine & LOD Studio](https://voidfab.github.io/bloodmagic/web_cine_lod/) · [Physics & Motion Studio](https://voidfab.github.io/bloodmagic/web_xpbd_motion/) · [Cinema Studio](https://voidfab.github.io/bloodmagic/web_cinema_studio/) · [Film Render Studio](https://voidfab.github.io/bloodmagic/web_film_render/) · [Motion Comp Studio](https://voidfab.github.io/bloodmagic/web_motion_comp/) · [Signature Showcase](https://voidfab.github.io/bloodmagic/web_signature_showcase/) |
| **Instruments and audio** | [Kinetic Board](https://voidfab.github.io/bloodmagic/web_kinetic_board/) · [Patch Bay](https://voidfab.github.io/bloodmagic/web_patch_bay/) · [LIDAR Scan](https://voidfab.github.io/bloodmagic/web_lidar_scan/) · [Magic Page](https://voidfab.github.io/bloodmagic/web_magic_page/) · [Umbra Studio](https://voidfab.github.io/bloodmagic/web_umbra_studio/) · [Synth & Rig Studio](https://voidfab.github.io/bloodmagic/web_synth_rig/) · [Audio Pro & Mastering Studio](https://voidfab.github.io/bloodmagic/web_audio_master/) · [Spatial Master Studio](https://voidfab.github.io/bloodmagic/web_spatial_master/) · [Voice VQE Lab](https://voidfab.github.io/bloodmagic/web_voice_vqe/) · [Broadcast Show Studio](https://voidfab.github.io/bloodmagic/web_broadcast_show/) · [Terminal 3D & GlyphFit Studio](https://voidfab.github.io/bloodmagic/web_glyphfit/) |
| **Data, systems and protocols** | [SQL & Columnar DB Studio](https://voidfab.github.io/bloodmagic/web_db_engine/) · [Storage Engine Studio](https://voidfab.github.io/bloodmagic/web_storage_engine/) · [Vault CAS Studio](https://voidfab.github.io/bloodmagic/web_vault_cas/) · [Codec Lab Studio](https://voidfab.github.io/bloodmagic/web_codec_lab/) · [Sync Telemetry Studio](https://voidfab.github.io/bloodmagic/web_sync_telemetry/) · [Net Proto Studio](https://voidfab.github.io/bloodmagic/web_net_proto/) · [Transport Raft Studio](https://voidfab.github.io/bloodmagic/web_transport_raft/) · [Reach Mesh & Doors Studio](https://voidfab.github.io/bloodmagic/web_reach_mesh/) · [Policy Mesh Studio](https://voidfab.github.io/bloodmagic/web_policy_mesh/) · [Crypto Wire Studio](https://voidfab.github.io/bloodmagic/web_crypto_wire/) · [Pipeline Ops Studio](https://voidfab.github.io/bloodmagic/web_pipeline_ops/) · [Compiler, SSA & Graph Studio](https://voidfab.github.io/bloodmagic/web_compiler_ssa/) · [Formal Verify Studio](https://voidfab.github.io/bloodmagic/web_formal_verify/) · [Quant Ledger Studio](https://voidfab.github.io/bloodmagic/web_quant_ledger/) · [Industrial Bus Studio](https://voidfab.github.io/bloodmagic/web_industrial_bus/) · [SIGINT Feed Studio](https://voidfab.github.io/bloodmagic/web_sigint_feed/) · [SIGINT SDR & RF Bus Studio](https://voidfab.github.io/bloodmagic/web_sigint_sdr/) · [Channel Code Studio](https://voidfab.github.io/bloodmagic/web_channel_code/) |
| **Science, maths and machine learning** | [Sci Compute Studio](https://voidfab.github.io/bloodmagic/web_sci_compute/) · [Sparse PDE Studio](https://voidfab.github.io/bloodmagic/web_sparse_pde/) · [Manifold Opt Studio](https://voidfab.github.io/bloodmagic/web_manifold_opt/) · [Bayes + Causal Studio](https://voidfab.github.io/bloodmagic/web_bayes_causal/) · [Sim + Reliability Studio](https://voidfab.github.io/bloodmagic/web_sim_reliability/) · [Algebra Compute Studio](https://voidfab.github.io/bloodmagic/web_algebra_compute/) · [Quantum Sim Studio](https://voidfab.github.io/bloodmagic/web_quantum_sim/) · [Physics Sim Studio](https://voidfab.github.io/bloodmagic/web_physics_sim/) · [Mech Aero Studio](https://voidfab.github.io/bloodmagic/web_mech_aero/) · [Genomics Bio Studio](https://voidfab.github.io/bloodmagic/web_genomics_bio/) · [Robotics SLAM Studio](https://voidfab.github.io/bloodmagic/web_robotics_slam/) · [Flight Control Studio](https://voidfab.github.io/bloodmagic/web_flight_control/) · [CAD & NURBS Geometry Studio](https://voidfab.github.io/bloodmagic/web_cad_geom/) · [Vision, CV & Document Studio](https://voidfab.github.io/bloodmagic/web_vision_cv/) · [Edge ML Studio](https://voidfab.github.io/bloodmagic/web_edge_ml/) · [AI Sandbox Studio](https://voidfab.github.io/bloodmagic/web_ai_sandbox/) |

## Package catalog

436 libraries and 10 tools. Open a group to browse, or [search the API reference](https://voidfab.github.io/bloodmagic/api/).

<details>
<summary><b>Core logic</b> · 208 packages · app plumbing, protocols, storage, maths and simulation</summary>

In `libs/core`.

#### App foundations

| Package | What it does |
| --- | --- |
| [`bm_core`](libs/core/bm_core/) | Frame pacing, frame statistics and dirty tracking |
| [`bm_app`](libs/core/bm_app/) | Application shell that combines theme, layout, docking, forms and plugins |
| [`bm_theme`](libs/core/bm_theme/) | Six themes, edge profiles, contrast checks and spring motion |
| [`bm_tokens`](libs/core/bm_tokens/) | Design tokens with Oklab ramps, exported to Blood, CSS, WGSL and JSON |
| [`bm_layout`](libs/core/bm_layout/) | Single-pass flexbox, split-pane and constraint layout |
| [`bm_plugin`](libs/core/bm_plugin/) | Capability-scoped plugin registry and lifecycle hooks |
| [`bm_effects`](libs/core/bm_effects/) | UI services, middleware layers and linear guards |
| [`bm_signals`](libs/core/bm_signals/) | Glitch-free reactive signals with batching and undo |
| [`bm_anim`](libs/core/bm_anim/) | Interruptible springs, FLIP transitions and scroll momentum |
| [`bm_state_machine`](libs/core/bm_state_machine/) | Hierarchical statecharts with history and Mermaid export |
| [`bm_undo_tree`](libs/core/bm_undo_tree/) | Branching undo and redo with checkpoints |
| [`bm_a11y`](libs/core/bm_a11y/) | Accessibility tree, focus management and live announcements |
| [`bm_parallel`](libs/core/bm_parallel/) | Columnar UI data, SIMD hit testing and structured parallelism |
| [`bm_task_graph`](libs/core/bm_task_graph/) | Deterministic task scheduling with critical path and trace export |
| [`bm_storybook`](libs/core/bm_storybook/) | Component stories, edge previews and visual diffs |
| [`bm_docgen`](libs/core/bm_docgen/) | API documentation extractor and search index |
| [`bm_perf_lab`](libs/core/bm_perf_lab/) | WASM size budgets, frame budgets and visual regression gates |
| [`bm_perf_profiler`](libs/core/bm_perf_profiler/) | CPU and GPU flamegraphs, percentiles and Chrome Trace export |
| [`bm_verify`](libs/core/bm_verify/) | Property tests and model checks across the core UI packages |

#### Agents and automation

| Package | What it does |
| --- | --- |
| [`bm_ui_driver`](libs/core/bm_ui_driver/) | Lets an agent inspect and drive an app through stable element references |
| [`bm_ui_inspector_mcp`](libs/core/bm_ui_inspector_mcp/) | Semantic UI tree diffs, locators and action replay over MCP |
| [`bm_mcp_server`](libs/core/bm_mcp_server/) | MCP server core with JSON-RPC framing and capability guards |
| [`bm_driver_suite`](libs/core/bm_driver_suite/) | Scenario runner with flake detection and JUnit reports |
| [`bm_scene_script`](libs/core/bm_scene_script/) | Text format for 3D scenes, with overlap and layout audits |
| [`bm_vsh_sandbox`](libs/core/bm_vsh_sandbox/) | In-memory shell and file system with strict limits |
| [`bm_wasm_fuel`](libs/core/bm_wasm_fuel/) | WebAssembly interpreter with fuel limits |
| [`bm_expr_vm`](libs/core/bm_expr_vm/) | Fuel-limited expression compiler and virtual machine |
| [`bm_oath_proofs`](libs/core/bm_oath_proofs/) | Sorting and search routines that return checkable proofs |

#### Data, documents and storage

| Package | What it does |
| --- | --- |
| [`bm_json_query`](libs/core/bm_json_query/) | JSONPath and jq-style queries with redaction and structural diffs |
| [`bm_schema_valid`](libs/core/bm_schema_valid/) | JSON parsing and schema validation |
| [`bm_config_toml`](libs/core/bm_config_toml/) | Layered TOML and .env configuration with provenance |
| [`bm_template_ast`](libs/core/bm_template_ast/) | Sandboxed templates with safe escaping |
| [`bm_stream_md`](libs/core/bm_stream_md/) | Incremental Markdown parser that emits block patches |
| [`bm_regex_lite`](libs/core/bm_regex_lite/) | Linear-time regular expressions |
| [`bm_peg_parser`](libs/core/bm_peg_parser/) | Packrat PEG parser with bounded memory |
| [`bm_pdf_mini`](libs/core/bm_pdf_mini/) | Small PDF writer and verifier |
| [`bm_qr_barcode`](libs/core/bm_qr_barcode/) | QR codes and 1D barcodes |
| [`bm_stored_zip`](libs/core/bm_stored_zip/) | Reader and deterministic writer for stored ZIP files |
| [`bm_binary_pack`](libs/core/bm_binary_pack/) | Varints, checksums and tagged binary frames |
| [`bm_sql_parse`](libs/core/bm_sql_parse/) | SQL parser and type checker |
| [`bm_sql_lite`](libs/core/bm_sql_lite/) | Small embedded SQL engine |
| [`bm_rel_plan`](libs/core/bm_rel_plan/) | Join optimizer with histograms |
| [`bm_columnar_vec`](libs/core/bm_columnar_vec/) | Vectorized columnar query execution |
| [`bm_mvcc_txn`](libs/core/bm_mvcc_txn/) | Snapshot and serializable transactions |
| [`bm_btree_kv`](libs/core/bm_btree_kv/) | Ordered B+Tree key-value store with snapshots |
| [`bm_lsm_memtable`](libs/core/bm_lsm_memtable/) | LSM tree with SSTables and compaction |
| [`bm_wal_frames`](libs/core/bm_wal_frames/) | Write-ahead log frames and a slotted-page cache |
| [`bm_fulltext_index`](libs/core/bm_fulltext_index/) | Full-text search with BM25F ranking |
| [`bm_timeseries_db`](libs/core/bm_timeseries_db/) | Compressed time series, downsampling and anomaly detection |
| [`bm_prob_sketch`](libs/core/bm_prob_sketch/) | Bloom, HyperLogLog, Count-Min, quantile and MinHash sketches |
| [`bm_consistent_ring`](libs/core/bm_consistent_ring/) | Consistent hashing and Maglev tables |
| [`bm_event_replay`](libs/core/bm_event_replay/) | Branching event log with checkpoints and time travel |
| [`bm_crdt_state`](libs/core/bm_crdt_state/) | Convergent counters, sets and maps |
| [`bm_merkle_cas`](libs/core/bm_merkle_cas/) | Content-addressed store with Merkle proofs |
| [`bm_patch_diff`](libs/core/bm_patch_diff/) | Binary deltas, unified patches and three-way merge |

#### Compression and coding

| Package | What it does |
| --- | --- |
| [`bm_compress_lz`](libs/core/bm_compress_lz/) | LZ4, delta and Huffman codecs |
| [`bm_lz_match`](libs/core/bm_lz_match/) | LZ77 match finding with greedy, lazy and optimal parsing |
| [`bm_ans_entropy`](libs/core/bm_ans_entropy/) | rANS, tANS and Huffman entropy coding |
| [`bm_bwt_mtf`](libs/core/bm_bwt_mtf/) | Burrows-Wheeler and move-to-front transforms |
| [`bm_wavelet_codec`](libs/core/bm_wavelet_codec/) | Lossless and progressive wavelet image coding |
| [`bm_fec_codec`](libs/core/bm_fec_codec/) | Reed-Solomon, Hamming and Viterbi error correction |
| [`bm_ldpc_bp`](libs/core/bm_ldpc_bp/) | LDPC codes with belief propagation |
| [`bm_polar_code`](libs/core/bm_polar_code/) | Polar codes with list decoding |
| [`bm_turbo_bcjr`](libs/core/bm_turbo_bcjr/) | Turbo codes with BCJR decoding |
| [`bm_rateless_lt`](libs/core/bm_rateless_lt/) | Fountain codes for recovering lost packets |

#### Networking and protocols

| Package | What it does |
| --- | --- |
| [`bm_wire_rpc`](libs/core/bm_wire_rpc/) | Framed RPC with checksums and backpressure |
| [`bm_http_codec`](libs/core/bm_http_codec/) | HTTP/1.1 and WebSocket framing |
| [`bm_dns_wire`](libs/core/bm_dns_wire/) | DNS and mDNS messages |
| [`bm_quic_frame`](libs/core/bm_quic_frame/) | QUIC packet headers and frames |
| [`bm_tls_record`](libs/core/bm_tls_record/) | TLS 1.3 record framing and inspection, without cryptography |
| [`bm_sdp_rtp`](libs/core/bm_sdp_rtp/) | SDP, RTP and RTCP |
| [`bm_ssh_wire`](libs/core/bm_ssh_wire/) | SSH keys, signatures and certificates on the wire |
| [`bm_pcap_inspect`](libs/core/bm_pcap_inspect/) | Packet capture parsing, filters and flows |
| [`bm_net_sim`](libs/core/bm_net_sim/) | Network simulator with loss, latency and congestion control |
| [`bm_raft_core`](libs/core/bm_raft_core/) | Raft consensus state machine |
| [`bm_rate_governor`](libs/core/bm_rate_governor/) | Token bucket, sliding window, GCRA and adaptive limits |
| [`bm_circuit_mesh`](libs/core/bm_circuit_mesh/) | Circuit breakers and bulkheads |
| [`bm_syslog_cef`](libs/core/bm_syslog_cef/) | Syslog, CEF and trace context with redaction |
| [`bm_media_ingest`](libs/core/bm_media_ingest/) | Video ingest contracts for NDI, SRT, HLS, RTSP and WebRTC |
| [`bm_device_discovery`](libs/core/bm_device_discovery/) | UPnP, SSDP, mDNS and database discovery |
| [`bm_sensor_bus`](libs/core/bm_sensor_bus/) | Sensor pub-sub with MQTT wildcards and alerts |
| [`bm_reach_core`](libs/core/bm_reach_core/) | Reach wire contract and connection admission |
| [`bm_reach_kit`](libs/core/bm_reach_kit/) | Reach conformance rules and fault injection |
| [`bm_reach_client`](libs/core/bm_reach_client/) | Route racing, reconnects and route memory |
| [`bm_reach_media`](libs/core/bm_reach_media/) | Audio and video over RTP for Reach |
| [`bm_reach_pairing`](libs/core/bm_reach_pairing/) | Device pairing, invites and approvals |
| [`bm_reach_doors`](libs/core/bm_reach_doors/) | Door seats, WebTransport and SCTP channels |
| [`bm_reach_wake`](libs/core/bm_reach_wake/) | Wake-on-LAN and presence |
| [`bm_reach_blobs`](libs/core/bm_reach_blobs/) | Content-addressed asset transfer |

#### Security and policy

| Package | What it does |
| --- | --- |
| [`bm_crypto_hash`](libs/core/bm_crypto_hash/) | SHA-256, BLAKE2s, HMAC and HKDF |
| [`bm_aead_hkdf`](libs/core/bm_aead_hkdf/) | ChaCha20-Poly1305 and HKDF |
| [`bm_asn1_x509`](libs/core/bm_asn1_x509/) | ASN.1 DER and X.509 inspection |
| [`bm_cbor_cose`](libs/core/bm_cbor_cose/) | CBOR and COSE messages |
| [`bm_policy_eval`](libs/core/bm_policy_eval/) | Role and attribute access rules with explicit deny |
| [`bm_token_claims`](libs/core/bm_token_claims/) | JWT and JWS parsing and claim checks |

#### Media, vision and codecs

| Package | What it does |
| --- | --- |
| [`bm_mp4_isobmff`](libs/core/bm_mp4_isobmff/) | MP4 and CMAF boxes, muxing and seeking |
| [`bm_mpeg_ts`](libs/core/bm_mpeg_ts/) | MPEG transport streams |
| [`bm_dash_hls`](libs/core/bm_dash_hls/) | DASH and HLS playlists with adaptive bitrate |
| [`bm_osc_dmx`](libs/core/bm_osc_dmx/) | OSC, DMX512, Art-Net and sACN show control |
| [`bm_image_cv`](libs/core/bm_image_cv/) | Blur, gradients, thresholds, components and corners |
| [`bm_cv_edges`](libs/core/bm_cv_edges/) | Canny edges and corner detectors |
| [`bm_cv_morph`](libs/core/bm_cv_morph/) | Morphology, labelling and distance transforms |
| [`bm_cv_homography`](libs/core/bm_cv_homography/) | Homography fitting, warping and phase correlation |
| [`bm_cv_color_hdr`](libs/core/bm_cv_color_hdr/) | Tone mapping, CLAHE, bilateral filtering and color difference |
| [`bm_color_profile`](libs/core/bm_color_profile/) | Color spaces, conversions, contrast and tone mapping |
| [`bm_vtracer`](libs/core/bm_vtracer/) | Trace bitmaps into SVG and DXF |
| [`bm_gaussian_splat`](libs/core/bm_gaussian_splat/) | Gaussian splat scenes, projection and rendering |
| [`bm_spatial_pose`](libs/core/bm_spatial_pose/) | Camera poses, rays, triangulation and reprojection |
| [`bm_patina_pbr`](libs/core/bm_patina_pbr/) | Tileable PBR material maps |
| [`bm_mesh_io`](libs/core/bm_mesh_io/) | OBJ, STL, PLY and SVG import and export |
| [`bm_granular_synth`](libs/core/bm_granular_synth/) | Granular synthesis |
| [`bm_pitch_time`](libs/core/bm_pitch_time/) | Pitch shifting and time stretching |
| [`bm_dynamics_master`](libs/core/bm_dynamics_master/) | Compression, multiband dynamics and limiting |
| [`bm_spatial_hrtf`](libs/core/bm_spatial_hrtf/) | Binaural panning and ambisonics |

#### Terminal graphics

| Package | What it does |
| --- | --- |
| [`bm_term_3d`](libs/core/bm_term_3d/) | Shaded 3D meshes in the terminal |
| [`bm_term_mesh_gen`](libs/core/bm_term_mesh_gen/) | Procedural meshes for terminal scenes |
| [`bm_term_chart`](libs/core/bm_term_chart/) | Braille line, candle and heatmap charts |
| [`bm_term_diff`](libs/core/bm_term_diff/) | Minimal ANSI screen updates |
| [`bm_glyphfit_core`](libs/core/bm_glyphfit_core/) | Match image regions to glyph shapes |
| [`bm_glyphfit_charsets`](libs/core/bm_glyphfit_charsets/) | Eleven glyph sets, including sextants and Braille |
| [`bm_glyphfit_color`](libs/core/bm_glyphfit_color/) | Two-color cells and palettes |
| [`bm_glyphfit_sticky`](libs/core/bm_glyphfit_sticky/) | Reduce flicker between frames |

#### Mathematics and statistics

| Package | What it does |
| --- | --- |
| [`bm_linalg_dense`](libs/core/bm_linalg_dense/) | LU, Cholesky, QR, eigenvalues and SVD |
| [`bm_sparse_csr`](libs/core/bm_sparse_csr/) | Sparse matrices, reordering and incomplete factorization |
| [`bm_krylov_solve`](libs/core/bm_krylov_solve/) | CG, BiCGSTAB and GMRES solvers |
| [`bm_multigrid_pde`](libs/core/bm_multigrid_pde/) | Geometric multigrid for grid PDEs |
| [`bm_spectral_graph`](libs/core/bm_spectral_graph/) | Graph Laplacians, partitioning and diffusion |
| [`bm_graph_algos`](libs/core/bm_graph_algos/) | Shortest paths, components, spanning trees and flow |
| [`bm_opt_solver`](libs/core/bm_opt_solver/) | Root finding, BFGS, Nelder-Mead and linear programs |
| [`bm_ipm_qp`](libs/core/bm_ipm_qp/) | Interior-point quadratic programs |
| [`bm_admm_cone`](libs/core/bm_admm_cone/) | ADMM over cones |
| [`bm_mip_bnb`](libs/core/bm_mip_bnb/) | Mixed-integer programs with branch and bound |
| [`bm_mincost_flow`](libs/core/bm_mincost_flow/) | Minimum-cost flow and assignment |
| [`bm_ode_sim`](libs/core/bm_ode_sim/) | Adaptive, symplectic and stiff ODE solvers |
| [`bm_stats_prob`](libs/core/bm_stats_prob/) | Distributions, inference, regression and bootstrap |
| [`bm_kalman_pf`](libs/core/bm_kalman_pf/) | Unscented Kalman filters, smoothing and particle filters |
| [`bm_changepoint`](libs/core/bm_changepoint/) | Changepoints, forecasting and conformal intervals |
| [`bm_mcmc_hmc`](libs/core/bm_mcmc_hmc/) | Hamiltonian Monte Carlo and NUTS |
| [`bm_causal_dag`](libs/core/bm_causal_dag/) | Causal graphs, identification and effect estimates |
| [`bm_bigint_nt`](libs/core/bm_bigint_nt/) | Big integers and number theory |
| [`bm_poly_ntt`](libs/core/bm_poly_ntt/) | Polynomials, NTT and secret sharing |
| [`bm_sym_diff`](libs/core/bm_sym_diff/) | Symbolic differentiation and simplification |
| [`bm_interval_arith`](libs/core/bm_interval_arith/) | Interval arithmetic with certified roots |
| [`bm_quant_risk`](libs/core/bm_quant_risk/) | Option pricing, Greeks and portfolio risk |
| [`bm_ledger_double`](libs/core/bm_ledger_double/) | Hash-chained double-entry ledger |
| [`bm_orderbook_lob`](libs/core/bm_orderbook_lob/) | Limit order book and matching engine |
| [`bm_fix_wire`](libs/core/bm_fix_wire/) | FIX 4.4 message framing |

#### Machine learning

| Package | What it does |
| --- | --- |
| [`bm_tensor_ops`](libs/core/bm_tensor_ops/) | Float and int8 tensor operations |
| [`bm_tensor_quant`](libs/core/bm_tensor_quant/) | Eight-bit and four-bit weight quantization |
| [`bm_attn_kv`](libs/core/bm_attn_kv/) | Attention, rotary embeddings and KV cache |
| [`bm_lora_adapt`](libs/core/bm_lora_adapt/) | LoRA adapters and probability calibration |
| [`bm_bpe_token`](libs/core/bm_bpe_token/) | Byte-level BPE tokenizer and trainer |
| [`bm_vector_ann`](libs/core/bm_vector_ann/) | Approximate nearest-neighbor search |
| [`bm_mel_vad`](libs/core/bm_mel_vad/) | Streaming mel features and voice activity detection |

#### Simulation and physical science

| Package | What it does |
| --- | --- |
| [`bm_fdtd_wave`](libs/core/bm_fdtd_wave/) | Electromagnetic waves in 2D |
| [`bm_lbm_cfd`](libs/core/bm_lbm_cfd/) | Lattice Boltzmann fluid flow |
| [`bm_thermal_fem`](libs/core/bm_thermal_fem/) | Finite-element heat transfer |
| [`bm_truss_fea`](libs/core/bm_truss_fea/) | Truss and beam analysis with buckling |
| [`bm_airfoil_panel`](libs/core/bm_airfoil_panel/) | Airfoil pressure and streamlines |
| [`bm_spice_mna`](libs/core/bm_spice_mna/) | Circuit simulation in AC, DC and transient modes |
| [`bm_orbit_sgp4`](libs/core/bm_orbit_sgp4/) | Satellite tracks and passes from TLE data |
| [`bm_gjk_epa`](libs/core/bm_gjk_epa/) | Convex collision, penetration and time of impact |
| [`bm_des_sim`](libs/core/bm_des_sim/) | Discrete-event simulation |
| [`bm_queue_net`](libs/core/bm_queue_net/) | Queueing formulas and networks |
| [`bm_petri_net`](libs/core/bm_petri_net/) | Stochastic Petri nets |
| [`bm_reliability_ft`](libs/core/bm_reliability_ft/) | Fault trees, Weibull fits and availability |
| [`bm_qubit_sim`](libs/core/bm_qubit_sim/) | Statevector circuits and OpenQASM |
| [`bm_quantum_algos`](libs/core/bm_quantum_algos/) | Grover, phase estimation and teleportation |
| [`bm_stabilizer_qec`](libs/core/bm_stabilizer_qec/) | Stabilizer circuits and error correction |
| [`bm_density_matrix`](libs/core/bm_density_matrix/) | Open quantum systems and the Bloch sphere |
| [`bm_seq_align`](libs/core/bm_seq_align/) | Sequence alignment and FM-index search |
| [`bm_phylo_tree`](libs/core/bm_phylo_tree/) | Phylogenetic distances and trees |
| [`bm_rna_fold`](libs/core/bm_rna_fold/) | RNA folding and base-pair probabilities |
| [`bm_protein_chem`](libs/core/bm_protein_chem/) | Protein properties, digestion and reading frames |

#### Geometry and CAD

| Package | What it does |
| --- | --- |
| [`bm_halfedge_mesh`](libs/core/bm_halfedge_mesh/) | Half-edge meshes, subdivision and smoothing |
| [`bm_delaunay_voronoi`](libs/core/bm_delaunay_voronoi/) | Exact Delaunay triangulation and Voronoi cells |
| [`bm_csg_bsp`](libs/core/bm_csg_bsp/) | Solid booleans with BSP trees |
| [`bm_nurbs_cad`](libs/core/bm_nurbs_cad/) | NURBS curves and surfaces for CAD |
| [`bm_hex_grid`](libs/core/bm_hex_grid/) | Hexagonal geographic grid |
| [`bm_gcode_cnc`](libs/core/bm_gcode_cnc/) | G-code parsing and toolpath planning |

#### Robotics, radio and industrial

| Package | What it does |
| --- | --- |
| [`bm_pid_mpc`](libs/core/bm_pid_mpc/) | PID, Kalman and model-predictive control |
| [`bm_lqr_dare`](libs/core/bm_lqr_dare/) | LQR and LQG control |
| [`bm_ekf_fusion`](libs/core/bm_ekf_fusion/) | Attitude and position fusion with GPS checks |
| [`bm_motion_traj`](libs/core/bm_motion_traj/) | S-curve, minimum-jerk and Dubins trajectories |
| [`bm_kinematics_6dof`](libs/core/bm_kinematics_6dof/) | Arm kinematics and inverse kinematics |
| [`bm_astar_grid`](libs/core/bm_astar_grid/) | Grid path planning |
| [`bm_lidar_slam`](libs/core/bm_lidar_slam/) | Scan matching, occupancy maps and pose graphs |
| [`bm_mavlink_wire`](libs/core/bm_mavlink_wire/) | MAVLink v2 framing |
| [`bm_modbus_wire`](libs/core/bm_modbus_wire/) | Modbus RTU and TCP framing |
| [`bm_can_bus`](libs/core/bm_can_bus/) | CAN, CAN FD, DBC signals and ISO-TP |
| [`bm_ble_gatt`](libs/core/bm_ble_gatt/) | Bluetooth LE advertising and GATT |
| [`bm_nmea_gnss`](libs/core/bm_nmea_gnss/) | NMEA and UBX positioning messages |
| [`bm_adsb_ais`](libs/core/bm_adsb_ais/) | Aircraft and vessel message decoding |
| [`bm_sdr_iq`](libs/core/bm_sdr_iq/) | Complex baseband processing |
| [`bm_rf_demod`](libs/core/bm_rf_demod/) | AM, FM, PSK, QAM and FSK demodulation |
| [`bm_rf_dsp`](libs/core/bm_rf_dsp/) | Filters, mixing and spectrum analysis |
| [`bm_rf_channel`](libs/core/bm_rf_channel/) | Link budgets, fading and multipath |

#### Compilers, logic and builds

| Package | What it does |
| --- | --- |
| [`bm_cfg_ssa`](libs/core/bm_cfg_ssa/) | Control-flow graphs, dominators and SSA |
| [`bm_ssa_opt`](libs/core/bm_ssa_opt/) | SSA optimization passes with equivalence checks |
| [`bm_regalloc_ls`](libs/core/bm_regalloc_ls/) | Register allocation and scheduling |
| [`bm_bytecode_jit`](libs/core/bm_bytecode_jit/) | Metered bytecode virtual machine |
| [`bm_wasm_validate`](libs/core/bm_wasm_validate/) | WebAssembly validator and small interpreter |
| [`bm_sat_cdcl`](libs/core/bm_sat_cdcl/) | SAT solver with checkable proofs |
| [`bm_smt_simplex`](libs/core/bm_smt_simplex/) | Exact linear arithmetic solver |
| [`bm_datalog_fixpoint`](libs/core/bm_datalog_fixpoint/) | Datalog with provenance |
| [`bm_build_dag`](libs/core/bm_build_dag/) | Content-addressed build graph |
| [`bm_workflow_fsm`](libs/core/bm_workflow_fsm/) | Durable workflows with retries and compensation |
| [`bm_cron_sched`](libs/core/bm_cron_sched/) | Cron expressions, jitter and maintenance windows |

</details>

<details>
<summary><b>Interface</b> · 84 packages · components, editors, charts and complete workspaces</summary>

In `libs/ui`.

#### Components and editors

| Package | What it does |
| --- | --- |
| [`bm_studio`](libs/ui/bm_studio/) | Shared panels, headers, tabs and readouts |
| [`bm_chrome`](libs/ui/bm_chrome/) | Window chrome, tab strips and status bars |
| [`bm_surface`](libs/ui/bm_surface/) | Industrial controls and hit testing for portable surfaces |
| [`bm_forms`](libs/ui/bm_forms/) | Text inputs, scrubbers, comboboxes and color picker |
| [`bm_overlay`](libs/ui/bm_overlay/) | Menus, popovers, dialogs, drawers and tooltips |
| [`bm_toast_sheet`](libs/ui/bm_toast_sheet/) | Stacked toasts and snapping sheets |
| [`bm_table`](libs/ui/bm_table/) | Virtualized 100,000-row data grid and tree table |
| [`bm_table_pivot`](libs/ui/bm_table_pivot/) | CSV import and pivot tables |
| [`bm_tree`](libs/ui/bm_tree/) | Virtualized 100,000-node outliner |
| [`bm_layer_tree`](libs/ui/bm_layer_tree/) | Layer list with folding, reordering and opacity |
| [`bm_richtext`](libs/ui/bm_richtext/) | Virtualized 100,000-line code and log viewer |
| [`bm_rich_editor`](libs/ui/bm_rich_editor/) | Block editor with safe HTML and Markdown export |
| [`bm_markdown`](libs/ui/bm_markdown/) | Streaming Markdown documents |
| [`bm_chat_stream`](libs/ui/bm_chat_stream/) | Streaming AI conversations with reasoning and tool calls |
| [`bm_diff_viewer`](libs/ui/bm_diff_viewer/) | Code diffs, staging and inline comments |
| [`bm_data_inspector`](libs/ui/bm_data_inspector/) | JSON, TOML, YAML and binary inspector |
| [`bm_grid_sheet`](libs/ui/bm_grid_sheet/) | Spreadsheet grid with formulas |
| [`bm_spreadsheet_eval`](libs/ui/bm_spreadsheet_eval/) | Reactive formula engine |
| [`bm_calendar_gantt`](libs/ui/bm_calendar_gantt/) | Calendars, schedules and critical paths |
| [`bm_command_palette`](libs/ui/bm_command_palette/) | Fuzzy command palette |
| [`bm_hotkey_router`](libs/ui/bm_hotkey_router/) | Scoped shortcuts and key sequences |
| [`bm_icon_pack`](libs/ui/bm_icon_pack/) | 48 icons in three edge profiles |
| [`bm_light_controls`](libs/ui/bm_light_controls/) | Light dials, direct manipulation and signal strips |
| [`bm_tactile_deck`](libs/ui/bm_tactile_deck/) | Studio-instrument knobs, faders and switches |
| [`bm_kinetic_readout`](libs/ui/bm_kinetic_readout/) | Rolling numbers with sparklines |
| [`bm_devtools`](libs/ui/bm_devtools/) | Element inspector, focus order and frame profiler |

#### Layout, input and app state

| Package | What it does |
| --- | --- |
| [`bm_layout_flex`](libs/ui/bm_layout_flex/) | Full CSS flexbox solver |
| [`bm_layout_grid`](libs/ui/bm_layout_grid/) | CSS grid solver with subgrid |
| [`bm_dock`](libs/ui/bm_dock/) | Split-tree docking and tab strips |
| [`bm_dock_layout_v2`](libs/ui/bm_dock_layout_v2/) | Docking with tear-off windows and saved layouts |
| [`bm_multiwindow`](libs/ui/bm_multiwindow/) | Multi-monitor windows and session restore |
| [`bm_retained_ui`](libs/ui/bm_retained_ui/) | Keyed UI tree, reconciler, focus and routing |
| [`bm_ime_input`](libs/ui/bm_ime_input/) | IME composition, dead keys and chords |
| [`bm_gestures`](libs/ui/bm_gestures/) | Multi-pointer gestures and momentum |
| [`bm_clipboard_dnd`](libs/ui/bm_clipboard_dnd/) | Typed clipboard and drag and drop |
| [`bm_state_persist`](libs/ui/bm_state_persist/) | Snapshots, write-ahead log and migrations |
| [`bm_query`](libs/ui/bm_query/) | Data fetching, caching and optimistic updates |
| [`bm_crdt_text`](libs/ui/bm_crdt_text/) | Collaborative text editing |

#### Charts, graphs and canvases

| Package | What it does |
| --- | --- |
| [`bm_charts`](libs/ui/bm_charts/) | Streaming lines, candles, bars and heatmaps |
| [`bm_plot`](libs/ui/bm_plot/) | Scientific and statistical plots |
| [`bm_chart_3d_geo`](libs/ui/bm_chart_3d_geo/) | Hexbins, 3D projections and choropleths |
| [`bm_chart_network`](libs/ui/bm_chart_network/) | Force-directed and layered networks |
| [`bm_phosphor_scope`](libs/ui/bm_phosphor_scope/) | Oscilloscope and spectral waterfall |
| [`bm_canvas_pro`](libs/ui/bm_canvas_pro/) | Infinite canvas with snapping and culling |
| [`bm_nodegraph`](libs/ui/bm_nodegraph/) | Node editor with typed ports and undo |
| [`bm_flow_canvas`](libs/ui/bm_flow_canvas/) | Layered graphs and swimlane timelines |
| [`bm_shader_graph`](libs/ui/bm_shader_graph/) | Visual shader graph that writes WGSL and Metal |
| [`bm_agent_canvas`](libs/ui/bm_agent_canvas/) | Agent workflows, traces and costs |
| [`bm_svg_dom`](libs/ui/bm_svg_dom/) | SVG path and document parser |
| [`bm_cad_constraints`](libs/ui/bm_cad_constraints/) | 2D sketch constraint solver |

#### Motion and visual effects

| Package | What it does |
| --- | --- |
| [`bm_timeline`](libs/ui/bm_timeline/) | Keyframes, easing curves and clips |
| [`bm_motion_machine`](libs/ui/bm_motion_machine/) | Interactive animation state machines |
| [`bm_motion_choreo`](libs/ui/bm_motion_choreo/) | Shared-element motion and staggered cascades |
| [`bm_kinetic_type`](libs/ui/bm_kinetic_type/) | Animated typography |
| [`bm_optical_stage`](libs/ui/bm_optical_stage/) | 3D stage, orbital camera and picking |
| [`bm_lumen_hud`](libs/ui/bm_lumen_hud/) | Glass HUD and anchored callouts |
| [`bm_filament_fx`](libs/ui/bm_filament_fx/) | Light filaments, sparks and conduits |
| [`bm_surface_fx`](libs/ui/bm_surface_fx/) | Surface materials, sheen and transitions |
| [`bm_visual_craft`](libs/ui/bm_visual_craft/) | Procedural art studies and image comparison |
| [`bm_color_harmony`](libs/ui/bm_color_harmony/) | Color harmonies, contrast fixes and vision simulation |
| [`bm_tactile_audio`](libs/ui/bm_tactile_audio/) | Procedural sounds for controls |

#### Spatial, field and engineering views

| Package | What it does |
| --- | --- |
| [`bm_spatial_console`](libs/ui/bm_spatial_console/) | UI panels in 3D: picking, camera rig and cross-panel events |
| [`bm_security_console_app`](libs/ui/bm_security_console_app/) | Five-panel security operator workstation |
| [`bm_agent_control`](libs/ui/bm_agent_control/) | Control registry and command protocol for agents |
| [`bm_iso_blueprint`](libs/ui/bm_iso_blueprint/) | Isometric technical drawings and exploded views |
| [`bm_blueprint_audit`](libs/ui/bm_blueprint_audit/) | Assembly checks and print sheets |
| [`bm_blueprint_view`](libs/ui/bm_blueprint_view/) | Place devices in an exploded building |
| [`bm_schematic`](libs/ui/bm_schematic/) | Sections, leaders and motion for engineering drawings |
| [`bm_strata`](libs/ui/bm_strata/) | Geometry for interactive terrain plates |
| [`bm_relief`](libs/ui/bm_relief/) | Rasterize terrain, cut faces and marks with a shared camera and depth buffer |
| [`bm_strata_view`](libs/ui/bm_strata_view/) | Orbit a survey, follow equipment and print spatial sections |
| [`bm_section_view`](libs/ui/bm_section_view/) | Terrain, path and point-cloud sections |
| [`bm_point_view`](libs/ui/bm_point_view/) | Point-cloud drawing and picking |
| [`bm_workspace`](libs/ui/bm_workspace/) | Shared native and browser project editor for plans, flights, recordings, trails and tunnel sections |
| [`bm_field_studies`](libs/ui/bm_field_studies/) | Shared views for the Field Studies app |
| [`bm_field_recorder`](libs/ui/bm_field_recorder/) | Survey playback and recorder controls |
| [`bm_field_signals`](libs/ui/bm_field_signals/) | Radar, terrain, gauge and interval views |
| [`bm_riser`](libs/ui/bm_riser/) | Building network risers and isolation studies |
| [`bm_lineage`](libs/ui/bm_lineage/) | Dependency reachability and shortest paths |
| [`bm_folio`](libs/ui/bm_folio/) | Print layout with PNG and PDF output |
| [`bm_instruments`](libs/ui/bm_instruments/) | Signal and timetable instruments |
| [`bm_interchange`](libs/ui/bm_interchange/) | Transit maps, sections and journey sheets |
| [`bm_route_trace`](libs/ui/bm_route_trace/) | Draggable route strip with time and distance |
| [`bm_umbra`](libs/ui/bm_umbra/) | Audio-reactive optics and spectral instruments |

</details>

<details>
<summary><b>Graphics</b> · 69 packages · Metal, shaders, type, materials, 3D and simulation</summary>

In `libs/gpu`.

#### GPU foundations

| Package | What it does |
| --- | --- |
| [`metal`](libs/gpu/metal/) | Typed Metal bindings for compute, raster and shared surfaces |
| [`bm_gpu`](libs/gpu/bm_gpu/) | Reusable compute surfaces and staging buffers |
| [`bm_platform_gpu`](libs/gpu/bm_platform_gpu/) | Cross-platform backend contract and shader validation |
| [`bm_wgsl`](libs/gpu/bm_wgsl/) | Four core UI shaders from one WGSL source |
| [`bm_wgsl_suite`](libs/gpu/bm_wgsl_suite/) | Five more UI shaders from one WGSL source |
| [`bm_ui_draw`](libs/gpu/bm_ui_draw/) | The main UI renderer: panels, shadows, strokes and glyphs |
| [`bm_panel_raster`](libs/gpu/bm_panel_raster/) | Offscreen panel drawing with dirty-tile tracking |
| [`bm_render_graph`](libs/gpu/bm_render_graph/) | Frame graph with barriers, culling and aliasing |
| [`bm_atlas_pack`](libs/gpu/bm_atlas_pack/) | Texture atlas packing and uploads |
| [`bm_canvas`](libs/gpu/bm_canvas/) | Gauges, meters and scopes for native UI |
| [`bm_glass`](libs/gpu/bm_glass/) | Panels and overlays for native windows |
| [`bm_export`](libs/gpu/bm_export/) | MP4 video export and soak tests |

#### Type and vector drawing

| Package | What it does |
| --- | --- |
| [`bm_font`](libs/gpu/bm_font/) | TrueType and WOFF2 loading, shaping and rasterizing |
| [`bm_type`](libs/gpu/bm_type/) | GPU signed-distance type in six materials |
| [`bm_text_shaper`](libs/gpu/bm_text_shaper/) | Grapheme clusters, line breaks and glyph caching |
| [`bm_text_gpu`](libs/gpu/bm_text_gpu/) | Shaped text rendering for Metal and WGSL |
| [`bm_typeset`](libs/gpu/bm_typeset/) | Styled paragraphs with bidirectional text |
| [`bm_sdf_font_fx`](libs/gpu/bm_sdf_font_fx/) | Bevels, glows and metallic lettering |
| [`bm_vector`](libs/gpu/bm_vector/) | Paths, strokes, gradients and triangulation |
| [`bm_vector_path`](libs/gpu/bm_vector_path/) | Path booleans, offsets and flattening |

#### Light, materials and post-processing

| Package | What it does |
| --- | --- |
| [`bm_optics`](libs/gpu/bm_optics/) | Refraction, dispersion and liquid glass |
| [`bm_caustics`](libs/gpu/bm_caustics/) | Animated light field for native and web |
| [`bm_light_metal`](libs/gpu/bm_light_metal/) | Native surface for caustics and light controls |
| [`bm_optical_lut`](libs/gpu/bm_optical_lut/) | Spectral, blackbody, thin-film and blue-noise tables |
| [`bm_materials`](libs/gpu/bm_materials/) | Seven tileable PBR materials |
| [`bm_procedural_tex`](libs/gpu/bm_procedural_tex/) | Procedural texture baker |
| [`bm_looks`](libs/gpu/bm_looks/) | HDR, ASCII, dither, CRT and LED looks |
| [`bm_postfx`](libs/gpu/bm_postfx/) | Bloom, tone mapping, grading and film effects |
| [`bm_color_lut`](libs/gpu/bm_color_lut/) | Color lookup tables and CDL grading |
| [`bm_compositor_nodes`](libs/gpu/bm_compositor_nodes/) | Node compositor with keying and mattes |
| [`bm_video_surface`](libs/gpu/bm_video_surface/) | Video color conversion and multiview |
| [`bm_video_scopes`](libs/gpu/bm_video_scopes/) | Waveform, parade and vectorscope |
| [`bm_optical_flow`](libs/gpu/bm_optical_flow/) | Motion tracking and stabilization |
| [`bm_lighting`](libs/gpu/bm_lighting/) | 2D shadows and volumetric beams |
| [`bm_soft_shadows`](libs/gpu/bm_soft_shadows/) | Cascaded soft shadows |
| [`bm_gi_probes`](libs/gpu/bm_gi_probes/) | Diffuse light probes |
| [`bm_voxel_gi`](libs/gpu/bm_voxel_gi/) | Voxel raycasting and global illumination |
| [`bm_pathtrace`](libs/gpu/bm_pathtrace/) | Progressive path tracer |

#### 3D scenes and geometry

| Package | What it does |
| --- | --- |
| [`bm_scene`](libs/gpu/bm_scene/) | Raymarching shader prelude and camera |
| [`bm_scene3d`](libs/gpu/bm_scene3d/) | 3D math, cameras and flight instruments |
| [`bm_scene3d_gltf`](libs/gpu/bm_scene3d_gltf/) | glTF and GLB scenes |
| [`bm_camera_rig`](libs/gpu/bm_camera_rig/) | Orbit, fly, follow and rail cameras |
| [`bm_mesh_ops`](libs/gpu/bm_mesh_ops/) | Subdivision, smoothing and decimation |
| [`bm_lod_mesh`](libs/gpu/bm_lod_mesh/) | Level-of-detail chains |
| [`bm_bvh_accel`](libs/gpu/bm_bvh_accel/) | Bounding-volume hierarchy for ray queries |
| [`bm_csg_solid`](libs/gpu/bm_csg_solid/) | Solid booleans on meshes |
| [`bm_sdf3d`](libs/gpu/bm_sdf3d/) | Signed-distance modeling and raymarching |
| [`bm_nurbs_surf`](libs/gpu/bm_nurbs_surf/) | NURBS surfaces and tessellation |
| [`bm_spline_mesh`](libs/gpu/bm_spline_mesh/) | Tubes, ribbons and swept profiles |
| [`bm_curve_mesh`](libs/gpu/bm_curve_mesh/) | Torus knots, ribbons and geodesic wireframes |
| [`bm_field_ops`](libs/gpu/bm_field_ops/) | Jump-flood distance fields, normals and pixel sorting |
| [`bm_navmesh`](libs/gpu/bm_navmesh/) | Navigation meshes and path smoothing |
| [`bm_decals`](libs/gpu/bm_decals/) | Projected decals |
| [`bm_rig_ik`](libs/gpu/bm_rig_ik/) | Skeletons and inverse kinematics |
| [`bm_avatar_director`](libs/gpu/bm_avatar_director/) | Facial expression, lip sync and gaze |
| [`bm_lsystem`](libs/gpu/bm_lsystem/) | Procedural plants and structures |

#### Simulation and effects

| Package | What it does |
| --- | --- |
| [`bm_physics`](libs/gpu/bm_physics/) | Multi-pass GPU field solver |
| [`bm_xpbd`](libs/gpu/bm_xpbd/) | Cloth, rope and soft bodies |
| [`bm_cloth_hair`](libs/gpu/bm_cloth_hair/) | Hair simulation and shading |
| [`bm_fluid_fx`](libs/gpu/bm_fluid_fx/) | 2D fluids with vorticity |
| [`bm_fluid_3d`](libs/gpu/bm_fluid_3d/) | 3D smoke |
| [`bm_water_fft`](libs/gpu/bm_water_fft/) | FFT ocean and foam |
| [`bm_reaction_fx`](libs/gpu/bm_reaction_fx/) | Reaction-diffusion and cellular growth |
| [`bm_terrain_erosion`](libs/gpu/bm_terrain_erosion/) | Hydraulic and thermal erosion |
| [`bm_sky_atmos`](libs/gpu/bm_sky_atmos/) | Physical sky and aerial fog |
| [`bm_volumetrics`](libs/gpu/bm_volumetrics/) | Clouds and light shafts |
| [`bm_particles_gpu`](libs/gpu/bm_particles_gpu/) | Particles, force fields and ribbons |
| [`bm_vfx`](libs/gpu/bm_vfx/) | Embers, frost, shatter and swarm effects |
| [`bm_stage_fx`](libs/gpu/bm_stage_fx/) | Presentation zooms, pointer trails and skies |

</details>

<details>
<summary><b>Audio</b> · 21 packages · capture, processing, metering and synthesis</summary>

In `libs/audio`.

| Package | What it does |
| --- | --- |
| [`bm_audio`](libs/audio/bm_audio/) | Spectrum envelopes for audio-reactive visuals |
| [`bm_audio_io`](libs/audio/bm_audio_io/) | WAV, AIFF, FLAC and compressed-audio probing |
| [`bm_audio_codec_pcm`](libs/audio/bm_audio_codec_pcm/) | Broadcast WAV, RF64, ADPCM and lossless coding |
| [`bm_audio_input`](libs/audio/bm_audio_input/) | Capture engine with ring buffer and drift correction |
| [`bm_audio_graph`](libs/audio/bm_audio_graph/) | Audio processing graph |
| [`bm_audio_dsp_pro`](libs/audio/bm_audio_dsp_pro/) | EQ, compression, limiting and onset detection |
| [`bm_audio_meter`](libs/audio/bm_audio_meter/) | Loudness, true peak and stereo metering |
| [`bm_audio_lufs`](libs/audio/bm_audio_lufs/) | Loudness measurement and normalization |
| [`bm_audio_denoise`](libs/audio/bm_audio_denoise/) | Noise reduction, de-essing and click removal |
| [`bm_audio_reverb`](libs/audio/bm_audio_reverb/) | Feedback-delay-network reverb |
| [`bm_audio_vqe`](libs/audio/bm_audio_vqe/) | Echo cancellation, beamforming and voice enhancement |
| [`bm_audio_spectral`](libs/audio/bm_audio_spectral/) | Mel features, pitch and formants |
| [`bm_audio_ab_compare`](libs/audio/bm_audio_ab_compare/) | Objective A/B quality tests |
| [`bm_audio_capture_ui`](libs/audio/bm_audio_capture_ui/) | Models for capture and mastering screens |
| [`bm_synth_dsp`](libs/audio/bm_synth_dsp/) | Polyphonic synthesizer and FFT |
| [`bm_midi_seq`](libs/audio/bm_midi_seq/) | MIDI sequencing and arpeggios |
| [`bm_spatial_audio`](libs/audio/bm_spatial_audio/) | Binaural audio and room acoustics |
| [`bm_sound`](libs/audio/bm_sound/) | Procedural soundtrack synthesis |
| [`bm_drone`](libs/audio/bm_drone/) | Dark ambient soundscapes |
| [`bm_voice_fx`](libs/audio/bm_voice_fx/) | Formants, intercoms, tape and Morse |
| [`bm_ui_cues`](libs/audio/bm_ui_cues/) | Short interface sounds |

</details>

<details>
<summary><b>Instruments</b> · 15 packages · physical-looking controls and displays</summary>

In `libs/instruments`.

| Package | What it does |
| --- | --- |
| [`bm_controls`](libs/instruments/bm_controls/) | Sculpted keycaps, guards, encoders and faders |
| [`bm_tactile`](libs/instruments/bm_tactile/) | Dials, VU meters, tape reels and toggles |
| [`bm_patchbay`](libs/instruments/bm_patchbay/) | Patch cables, jacks and signal routing |
| [`bm_splitflap`](libs/instruments/bm_splitflap/) | Split-flap board, VFD and Nixie displays |
| [`bm_stripchart`](libs/instruments/bm_stripchart/) | Chart recorder and Nixie bank |
| [`bm_terminal`](libs/instruments/bm_terminal/) | CRT terminal, front panel and modem |
| [`bm_tilering`](libs/instruments/bm_tilering/) | Curved ring of CRT monitors |
| [`bm_wm`](libs/instruments/bm_wm/) | Spatial window manager |
| [`bm_lidar`](libs/instruments/bm_lidar/) | 65,536-point LiDAR renderer |
| [`bm_bathysphere`](libs/instruments/bm_bathysphere/) | Brass dials, pressure gauges and sonar |
| [`bm_camcorder`](libs/instruments/bm_camcorder/) | Handheld camera motion and night vision |
| [`bm_footage`](libs/instruments/bm_footage/) | Bodycam, CCTV, thermal and broadcast optics |
| [`bm_dossier`](libs/instruments/bm_dossier/) | Microfiche, paper and UV inspection |
| [`bm_entity`](libs/instruments/bm_entity/) | Multi-sensor sprite actors |
| [`bm_episode`](libs/instruments/bm_episode/) | Story-beat director for interactive episodes |

</details>

<details>
<summary><b>Maps</b> · 23 packages · coordinates, terrain, surveys, transit and point clouds</summary>

In `libs/maps`.

| Package | What it does |
| --- | --- |
| [`bm_geo`](libs/maps/bm_geo/) | Datums, projections, geoid heights and LAS records |
| [`bm_map_tiles`](libs/maps/bm_map_tiles/) | PMTiles archives, tile math and caching |
| [`bm_map_vector`](libs/maps/bm_map_vector/) | Vector tiles and street routing |
| [`bm_map_topo`](libs/maps/bm_map_topo/) | Terrain profiles, sightlines, hillshade and contours |
| [`bm_geotiff`](libs/maps/bm_geotiff/) | Elevation windows from GeoTIFF |
| [`bm_map_city`](libs/maps/bm_map_city/) | Building footprints and city views |
| [`bm_map_plans`](libs/maps/bm_map_plans/) | Calibrated plans, fixtures and sections |
| [`bm_blueprint`](libs/maps/bm_blueprint/) | Registered drawings, storeys and equipment |
| [`bm_map_time`](libs/maps/bm_map_time/) | Survey history and terrain change |
| [`bm_map_signals`](libs/maps/bm_map_signals/) | Station series, LiDAR and radar geometry |
| [`bm_field_data`](libs/maps/bm_field_data/) | Radar volumes and station observations |
| [`bm_laz`](libs/maps/bm_laz/) | Stream LASzip records and decode COPC nodes |
| [`bm_point_cloud`](libs/maps/bm_point_cloud/) | LAS and LAZ sampling, selection and export |
| [`bm_cloud_section`](libs/maps/bm_cloud_section/) | Cross sections through point clouds |
| [`bm_route_profile`](libs/maps/bm_route_profile/) | GPX and GeoJSON routes with elevation |
| [`bm_timetable`](libs/maps/bm_timetable/) | Transit schedules, paths and clocks |
| [`bm_drift`](libs/maps/bm_drift/) | Compare geographic tracks over time |
| [`bm_swarm`](libs/maps/bm_swarm/) | Sections and depth distributions of point events |
| [`bm_recording`](libs/maps/bm_recording/) | Field recordings for capture and playback |
| [`bm_project`](libs/maps/bm_project/) | Portable field projects and review archives |
| [`bm_map_workspace`](libs/maps/bm_map_workspace/) | Ordered layers, visibility and picking |
| [`bm_map_galaxy`](libs/maps/bm_map_galaxy/) | 100,000-star galaxy |
| [`bm_site_survey`](libs/maps/bm_site_survey/) | Ties terrain heights, an orthophoto and laser returns to a registered plan |

</details>

<details>
<summary><b>Cinema</b> · 8 packages · film and motion design written as code</summary>

In `libs/cinema`.

| Package | What it does |
| --- | --- |
| [`bm_cinema_core`](libs/cinema/bm_cinema_core/) | Frame-exact timelines, timecode and transitions |
| [`bm_film_timeline`](libs/cinema/bm_film_timeline/) | Film editing timeline with EDL and OTIO |
| [`bm_motion_script`](libs/cinema/bm_motion_script/) | Shot scripts with camera moves and titles |
| [`bm_code_video`](libs/cinema/bm_code_video/) | Storyboards in code with preflight checks |
| [`bm_scene_dsl`](libs/cinema/bm_scene_dsl/) | 3D scenes, lighting and shot checks |
| [`bm_motion_spring`](libs/cinema/bm_motion_spring/) | Springs, splines, stagger and camera shake |
| [`bm_frame_render`](libs/cinema/bm_frame_render/) | Deterministic video frame renderer |
| [`bm_subtitle_caption`](libs/cinema/bm_subtitle_caption/) | SRT and VTT captions with word timing |

</details>

<details>
<summary><b>Magic Page</b> · 5 packages · the kinetic console and its building blocks</summary>

In `libs/magic`.

| Package | What it does |
| --- | --- |
| [`bm_magic_motion`](libs/magic/bm_magic_motion/) | Boot, wavefront, fling and focus motion |
| [`bm_magic_instruments`](libs/magic/bm_magic_instruments/) | Rings, tracks, irises and swarms |
| [`bm_magic_looks`](libs/magic/bm_magic_looks/) | Skins, halftones, dot type and tilts |
| [`bm_magic_map`](libs/magic/bm_magic_map/) | Procedural island and feed wall |
| [`bm_magic_world`](libs/magic/bm_magic_world/) | World files and data for the console pages |

</details>

<details>
<summary><b>Integration and tools</b> · 13 packages · host bridges, generators and checks</summary>

In `libs/ffi` and `tools`.

#### Host integration

| Package | What it does |
| --- | --- |
| [`bm_cabi`](libs/ffi/bm_cabi/) | C ABI v4 with ten live Metal widgets, used by the Rust crate |
| [`bm_gpui_bridge`](libs/ffi/bm_gpui_bridge/) | GPUI protocol v6: swapchain, panel table and event rings |
| [`bm_plugin_wasm`](libs/ffi/bm_plugin_wasm/) | Host contract for sandboxed WebAssembly plugins |

#### Developer tools

| Package | What it does |
| --- | --- |
| [`bm_cli_scaffold`](tools/bm_cli_scaffold/) | Generate a desktop, GPUI or web starter |
| [`bm_starter_pack`](tools/bm_starter_pack/) | Build the downloadable starter archives |
| [`bm_browser_check`](tools/bm_browser_check/) | Check shared browser views before shipping |
| [`bm_storybook_codegen`](tools/bm_storybook_codegen/) | Build or check the Storybook catalog |
| [`bm_docgen_cli`](tools/bm_docgen_cli/) | Build or check the API reference |
| [`bm_wgsl_codegen`](tools/bm_wgsl_codegen/) | Compile WGSL to Metal, SPIR-V and HLSL |
| [`bm_benchmark`](tools/bm_benchmark/) | Shared workloads for native and WASM comparisons |
| [`bm_measure`](tools/bm_measure/) | Native timing runner for those workloads |
| [`bm_wasm_limit`](tools/bm_wasm_limit/) | Set a memory limit on standalone Blood WebAssembly workers |
| [`bm_study_data`](tools/bm_study_data/) | Compile public datasets into small archives |

</details>

Packages described as "framing" read and write message formats. They don't open connections.

## Native examples

116 programs in `examples/`. Run one with `blood run NAME.main`.

<details>
<summary><b>Show all examples</b></summary>

| Group | Programs |
| --- | --- |
| **Start here** | [`form_studio`](examples/form_studio/) · [`chart_studio`](examples/chart_studio/) · [`nodegraph_studio`](examples/nodegraph_studio/) · [`blood_workbench`](examples/blood_workbench/) · [`prism_canvas`](examples/prism_canvas/) · [`field_studies`](examples/field_studies/) |
| **Interface** | [`chrome_workbench`](examples/chrome_workbench/) · [`code_canvas`](examples/code_canvas/) · [`datagrid_studio`](examples/datagrid_studio/) · [`dock_studio`](examples/dock_studio/) · [`overlay_studio`](examples/overlay_studio/) · [`timeline_studio`](examples/timeline_studio/) · [`devtools_studio`](examples/devtools_studio/) · [`effects_studio`](examples/effects_studio/) · [`signature_showcase`](examples/signature_showcase/) · [`vector_studio`](examples/vector_studio/) · [`portable_type_demo`](examples/portable_type_demo/) · [`gpui_agent_studio`](examples/gpui_agent_studio/) |
| **Field and engineering** | [`field_survey`](examples/field_survey/) · [`field_recorder`](examples/field_recorder/) · [`field_signals`](examples/field_signals/) · [`project_workspace`](examples/project_workspace/) · [`interchange_studio`](examples/interchange_studio/) · [`instruments`](examples/instruments/) · [`map_atlas_studio`](examples/map_atlas_studio/) · [`strata_print`](examples/strata_print/) · [`spatial_plates`](examples/spatial_plates/) · [`umbra`](examples/umbra/) · [`umbra_desktop`](examples/umbra_desktop/) |
| **Graphics and film** | [`prism_studio`](examples/prism_studio/) · [`avatar_studio`](examples/avatar_studio/) · [`hyperfluid_console`](examples/hyperfluid_console/) · [`aetherium_os`](examples/aetherium_os/) · [`photonic_fluid_os`](examples/photonic_fluid_os/) · [`nexus_desktop`](examples/nexus_desktop/) · [`magic_page`](examples/magic_page/) · [`cinema_reel`](examples/cinema_reel/) · [`type_foundry`](examples/type_foundry/) · [`tactile_deck`](examples/tactile_deck/) · [`vfx_stage`](examples/vfx_stage/) · [`shadow_lab`](examples/shadow_lab/) · [`lidar_scan`](examples/lidar_scan/) · [`patch_bay`](examples/patch_bay/) · [`kinetic_board`](examples/kinetic_board/) |
| **Meridian Archive episodes** | [`signal09`](examples/signal09/) · [`orbital12`](examples/orbital12/) · [`frequency04`](examples/frequency04/) · [`stairwell087`](examples/stairwell087/) · [`mainframe079`](examples/mainframe079/) · [`siteecho`](examples/siteecho/) · [`meridian_vault`](examples/meridian_vault/) · [`blindspot`](examples/blindspot/) · [`microfiche1974`](examples/microfiche1974/) · [`specimen119`](examples/specimen119/) · [`glass_garden`](examples/glass_garden/) · [`invisible_wing`](examples/invisible_wing/) · [`exchange093`](examples/exchange093/) · [`platform04b`](examples/platform04b/) |
| **Terminal** | [`term_gfx_bench`](examples/term_gfx_bench/) · [`glyphfit_bench`](examples/glyphfit_bench/) · [`glyphfit_studio`](examples/glyphfit_studio/) |
| **Topic studios** | [`ai_sandbox_studio`](examples/ai_sandbox_studio/) · [`algebra_compute_studio`](examples/algebra_compute_studio/) · [`atmos_cmd_studio`](examples/atmos_cmd_studio/) · [`audio_master_studio`](examples/audio_master_studio/) · [`avatar_voxel_studio`](examples/avatar_voxel_studio/) · [`bayes_causal_studio`](examples/bayes_causal_studio/) · [`broadcast_show_studio`](examples/broadcast_show_studio/) · [`cad_geom_studio`](examples/cad_geom_studio/) · [`channel_code_studio`](examples/channel_code_studio/) · [`cine_lod_studio`](examples/cine_lod_studio/) · [`codec_lab_studio`](examples/codec_lab_studio/) · [`compiler_ssa_studio`](examples/compiler_ssa_studio/) · [`crypto_wire_studio`](examples/crypto_wire_studio/) · [`csg_nav_studio`](examples/csg_nav_studio/) · [`db_engine_studio`](examples/db_engine_studio/) · [`edge_ml_studio`](examples/edge_ml_studio/) · [`film_render_studio`](examples/film_render_studio/) · [`flight_control_studio`](examples/flight_control_studio/) · [`fluid_sdf_studio`](examples/fluid_sdf_studio/) · [`fluid_sheet_studio`](examples/fluid_sheet_studio/) · [`formal_verify_studio`](examples/formal_verify_studio/) · [`genomics_bio_studio`](examples/genomics_bio_studio/) · [`industrial_bus_studio`](examples/industrial_bus_studio/) · [`manifold_opt_studio`](examples/manifold_opt_studio/) · [`materials_vfx_studio`](examples/materials_vfx_studio/) · [`mech_aero_studio`](examples/mech_aero_studio/) · [`motion_comp_studio`](examples/motion_comp_studio/) · [`net_proto_studio`](examples/net_proto_studio/) · [`ocean_vol_studio`](examples/ocean_vol_studio/) · [`pathtrace_studio`](examples/pathtrace_studio/) · [`physics_motion_studio`](examples/physics_motion_studio/) · [`physics_sim_studio`](examples/physics_sim_studio/) · [`pipeline_ops_studio`](examples/pipeline_ops_studio/) · [`policy_mesh_studio`](examples/policy_mesh_studio/) · [`probe_graph_studio`](examples/probe_graph_studio/) · [`quant_ledger_studio`](examples/quant_ledger_studio/) · [`quantum_sim_studio`](examples/quantum_sim_studio/) · [`reach_mesh_studio`](examples/reach_mesh_studio/) · [`robotics_slam_studio`](examples/robotics_slam_studio/) · [`sci_compute_studio`](examples/sci_compute_studio/) · [`shadow_midi_studio`](examples/shadow_midi_studio/) · [`sigint_feed_studio`](examples/sigint_feed_studio/) · [`sigint_sdr_studio`](examples/sigint_sdr_studio/) · [`sim_reliability_studio`](examples/sim_reliability_studio/) · [`sparse_pde_studio`](examples/sparse_pde_studio/) · [`spatial_master_studio`](examples/spatial_master_studio/) · [`storage_engine_studio`](examples/storage_engine_studio/) · [`strand_hsm_studio`](examples/strand_hsm_studio/) · [`sync_telemetry_studio`](examples/sync_telemetry_studio/) · [`synth_rig_studio`](examples/synth_rig_studio/) · [`terrain_audio_studio`](examples/terrain_audio_studio/) · [`transport_raft_studio`](examples/transport_raft_studio/) · [`vault_cas_studio`](examples/vault_cas_studio/) · [`vision_cv_studio`](examples/vision_cv_studio/) · [`voice_vqe_lab`](examples/voice_vqe_lab/) |

</details>

There's also a [Rust and GPUI host](examples/gpui_host_demo/README.md) that shows ten live Metal widgets. For screenshots, video export and app bundles, see the [native example commands](NOTES.md#native-example-commands).

## Guides

| Topic | Guides |
| --- | --- |
| **Interface** | [Industrial components](docs/guides/industrial-components.md) · [Light controls](docs/guides/light-controls.md) · [Effects and linear guards](docs/guides/effects-and-linear-guards.md) · [Spatial console](docs/guides/spatial-console.md) |
| **Platforms** | [GPUI embedding](docs/guides/gpui-embedding.md) · [WebAssembly](docs/guides/zero-import-wasm.md) · [Shaders](docs/guides/single-source-wgsl-bnaga.md) · [HDR rendering](docs/guides/visual-craft-hdr-pipeline.md) |
| **Maps and surveys** | [Cartography](docs/guides/cartography.md) · [Project Workspace](docs/guides/workspace.md) · [Field surveys](docs/guides/field-survey.md) · [Survey control](docs/guides/survey-control.md) · [Survey history](docs/guides/history.md) · [Field Signals](docs/guides/signals.md) |
| **Drawings** | [Blueprints](docs/guides/blueprints.md) · [Schematics](docs/guides/schematic.md) · [Strata](docs/guides/strata.md) · [Field Studies](docs/guides/field-studies.md) · [Interchange](docs/guides/interchange.md) |

## How the repo fits together

```text
libs/       Reusable Blood packages, grouped by area
examples/   Native programs, plus the WebAssembly source for some studios
web/        WebAssembly source for the other studios
docs/       The published site: studios, Storybook, API reference and guides
rust/       Rust crate for embedding Blood surfaces in GPUI
tools/      Project generator, shader compiler, docs generators and checks
scripts/    Studio builds and browser checks
```

`workspace.blood` lists 573 packages. Eleven of them are WebAssembly entry points including the [map decoder](web/map_laz/), [`field_studies_wasm`](web/field_studies_wasm/), [`instruments_wasm`](web/instruments_wasm/), [`interchange_wasm`](web/interchange_wasm/), [`umbra_wasm`](web/umbra_wasm/), [`field_recorder`](web/field_recorder/), [`field_signals`](web/field_signals/), [`project_workspace`](web/project_workspace/), [`project_workspace_surface`](web/project_workspace_surface/), [`spatial_plates_wasm`](web/spatial_plates/) and [`spatial_plates_surface`](web/spatial_plates_surface/). The other browser packages build on their own, so a root `blood check` doesn't cover them.

## Contributing

Several people and agents may be working at once, so use a worktree for each change:

```sh
git worktree add -b feat/my-change ../bloodmagic-my-change origin/main
cd ../bloodmagic-my-change
```

While you work, test the packages you touch. Before you merge, check the whole workspace:

```sh
blood test bm_forms form_studio      # the packages you changed

blood check
blood lint
./scripts/compile_wgsl.sh            # needed once before the full suite
blood test --all-reaching --timeout 180
python3 scripts/check_docs.py
```

When you add a package, list it in `workspace.blood` and in the [catalog](#package-catalog). If you change a public API or a story, [regenerate the hosted docs](docs/guides/industrial-components.md#check-the-hosted-docs).

[NOTES.md](NOTES.md) keeps the longer package notes and past benchmark results.

## License

MIT. See [LICENSE](LICENSE). The sample data has its own terms: see the [Interchange](docs/web_interchange_studio/data/README.md) and [field sample](docs/web_project_studio/data/README.md) notes, including the Bedretto scan by Pooya Hamdi under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
