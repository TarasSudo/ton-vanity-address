// zig c++ -target wasm32-freestanding -msimd128 -O3 -nostdlib -s -Wl,--no-entry -Wl,--export=run -Wl,--export=buffer batch.cpp -o batch.wasm
#define __declspec(x)
#include "../seeds.cpp"
static unsigned char batch[768];
extern "C" void run() {
    for (int i = 0; i < 4; i += lanes)
        derive4(batch + 128*i, batch + 512 + 64*i);
}
extern "C" unsigned char* buffer() { return batch; }
