// Four independent BIP39 derivations, empty passphrase, 12 English words.
// Build: zig c++ -O3 -mavx2 -shared -nostdlib++ -fno-exceptions -fno-rtti seeds.cpp -o seeds.dll
using U = unsigned long long;
#ifdef __wasm_simd128__
constexpr int lanes = 2;
#else
constexpr int lanes = 4;
#endif
using V = U __attribute__((vector_size(lanes * sizeof(U))));
struct State { V h[8]; };

// SHA-512 round constants (FIPS 180-4).
constexpr U K[] = {

    0x428a2f98d728ae22ULL, 0x7137449123ef65cdULL, 0xb5c0fbcfec4d3b2fULL, 0xe9b5dba58189dbbcULL,
    0x3956c25bf348b538ULL, 0x59f111f1b605d019ULL, 0x923f82a4af194f9bULL, 0xab1c5ed5da6d8118ULL,
    0xd807aa98a3030242ULL, 0x12835b0145706fbeULL, 0x243185be4ee4b28cULL, 0x550c7dc3d5ffb4e2ULL,
    0x72be5d74f27b896fULL, 0x80deb1fe3b1696b1ULL, 0x9bdc06a725c71235ULL, 0xc19bf174cf692694ULL,
    0xe49b69c19ef14ad2ULL, 0xefbe4786384f25e3ULL, 0xfc19dc68b8cd5b5ULL, 0x240ca1cc77ac9c65ULL,
    0x2de92c6f592b0275ULL, 0x4a7484aa6ea6e483ULL, 0x5cb0a9dcbd41fbd4ULL, 0x76f988da831153b5ULL,
    0x983e5152ee66dfabULL, 0xa831c66d2db43210ULL, 0xb00327c898fb213fULL, 0xbf597fc7beef0ee4ULL,
    0xc6e00bf33da88fc2ULL, 0xd5a79147930aa725ULL, 0x6ca6351e003826fULL, 0x142929670a0e6e70ULL,
    0x27b70a8546d22ffcULL, 0x2e1b21385c26c926ULL, 0x4d2c6dfc5ac42aedULL, 0x53380d139d95b3dfULL,
    0x650a73548baf63deULL, 0x766a0abb3c77b2a8ULL, 0x81c2c92e47edaee6ULL, 0x92722c851482353bULL,
    0xa2bfe8a14cf10364ULL, 0xa81a664bbc423001ULL, 0xc24b8b70d0f89791ULL, 0xc76c51a30654be30ULL,
    0xd192e819d6ef5218ULL, 0xd69906245565a910ULL, 0xf40e35855771202aULL, 0x106aa07032bbd1b8ULL,
    0x19a4c116b8d2d0c8ULL, 0x1e376c085141ab53ULL, 0x2748774cdf8eeb99ULL, 0x34b0bcb5e19b48a8ULL,
    0x391c0cb3c5c95a63ULL, 0x4ed8aa4ae3418acbULL, 0x5b9cca4f7763e373ULL, 0x682e6ff3d6b2b8a3ULL,
    0x748f82ee5defb2fcULL, 0x78a5636f43172f60ULL, 0x84c87814a1f0ab72ULL, 0x8cc702081a6439ecULL,
    0x90befffa23631e28ULL, 0xa4506cebde82bde9ULL, 0xbef9a3f7b2c67915ULL, 0xc67178f2e372532bULL,
    0xca273eceea26619cULL, 0xd186b8c721c0c207ULL, 0xeada7dd6cde0eb1eULL, 0xf57d4f7fee6ed178ULL,
    0x6f067aa72176fbaULL, 0xa637dc5a2c898a6ULL, 0x113f9804bef90daeULL, 0x1b710b35131c471bULL,
    0x28db77f523047d84ULL, 0x32caab7b40c72493ULL, 0x3c9ebe0a15c9bebcULL, 0x431d67c49c100d4cULL,
    0x4cc5d4becb3e42b6ULL, 0x597f299cfc657e2aULL, 0x5fcb6fab3ad6faecULL, 0x6c44198c4a475817ULL
};

template<int N> inline V rot(V x) { return (x >> N) | (x << (64-N)); }

static State compress(const State& s, V* w) {
    V a=s.h[0], b=s.h[1], c=s.h[2], d=s.h[3];
    V e=s.h[4], f=s.h[5], g=s.h[6], h=s.h[7];
    #ifdef __wasm_simd128__
    #pragma clang loop unroll_count(16)
    #else
    #pragma clang loop unroll(full)
    #endif
    for (int i=0; i<80; ++i) {
        if (i>=16) {
            V x=w[(i-15)%16], y=w[(i-2)%16];
            w[i%16] += (rot<1>(x)^rot<8>(x)^(x>>7)) + w[(i-7)%16]
                      + (rot<19>(y)^rot<61>(y)^(y>>6));
        }
        V t=h+(rot<14>(e)^rot<18>(e)^rot<41>(e))+(g^(e&(f^g)))+K[i]+w[i%16];
        V u=(rot<28>(a)^rot<34>(a)^rot<39>(a))+((a&b)|(c&(a^b)));
        h=g; g=f; f=e; e=d+t; d=c; c=b; b=a; a=t+u;
    }
    return {{s.h[0]+a,s.h[1]+b,s.h[2]+c,s.h[3]+d,
             s.h[4]+e,s.h[5]+f,s.h[6]+g,s.h[7]+h}};
}

static State digest64(const State& pad, const State& msg) {
    V w[16]={};
    for(int i=0;i<8;i++) w[i]=msg.h[i];
    w[8]=V{}+0x8000000000000000ULL;
    w[15]=V{}+1536ULL;
    return compress(pad,w);
}

// Input: four zero-padded 128-byte keys. Output: four 64-byte seeds.
extern "C" __declspec(dllexport) void derive4(const unsigned char* keys, unsigned char* out) {
    constexpr U iv[] = {0x6a09e667f3bcc908ULL, 0xbb67ae8584caa73bULL, 0x3c6ef372fe94f82bULL, 0xa54ff53a5f1d36f1ULL, 0x510e527fade682d1ULL, 0x9b05688c2b3e6c1fULL, 0x1f83d9abfb41bd6bULL, 0x5be0cd19137e2179ULL};
    State initial, pads[2];
    for(int i=0;i<8;i++) initial.h[i]=V{}+iv[i];
    V w[16];
    for(int p=0;p<2;p++) {
        for(int i=0;i<16;i++) {
            V key={};
            for(int j=0;j<lanes;j++) {
                U v;
                __builtin_memcpy(&v,keys+128*j+8*i,8);
                key[j]=__builtin_bswap64(v);
            }
            w[i]=key^(p ? 0x5c5c5c5c5c5c5c5cULL : 0x3636363636363636ULL);
        }
        pads[p]=compress(initial,w);
    }
    for(auto& v:w) v=V{};
    w[0]=V{}+0x6d6e656d6f6e6963ULL; // "mnemonic"
    w[1]=V{}+0x0000000180000000ULL; // block 1 and padding
    w[15]=V{}+1120ULL;
    State u=digest64(pads[1],compress(pads[0],w)), result=u;
    for(int r=1;r<2048;r++) {
        u=digest64(pads[1],digest64(pads[0],u));
        for(int i=0;i<8;i++) result.h[i]^=u.h[i];
    }
    for(int i=0;i<8;i++) for(int j=0;j<lanes;j++) {
        U v=__builtin_bswap64(result.h[i][j]);
        __builtin_memcpy(out+64*j+8*i,&v,8);
    }
}
