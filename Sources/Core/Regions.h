// Keep the scalar implementation in regions.js as the reference. "raw" is
// unadjusted sRGB so lighting edits cannot move a mask. All input buffers
// share the same oriented extent. The output starts as a copy of src.
static inline double unit07(double v) { return clamp(v, 0, 1); }
static inline double room07(double v, double t) {
  return t > 0 ? (255-v)/t : t < 0 ? -v/t : 1;
}
static inline double sky07(double r, double g, double b) {
  double blue = unit07((b-r-7)/32)*unit07((g-r+2)/15)*unit07((b-g+17)/21);
  double lo = lower(r,lower(g,b)), hi = upper(r,upper(g,b));
  double cloud = unit07((lo-139)/57)*unit07((38-hi+lo)/23);
  return upper(blue*unit07((b-85)/65),cloud);
}
static inline double face07(double r, double g, double b) {
  double red = r-g, wash = g-b;
  return unit07((red+4)/17)*unit07((wash+16)/19)*unit07((100-red)/38)*
         unit07((95-wash)/32)*unit07((r-20)/36)*unit07((255-g)/20);
}
__attribute__((export_name("regions"))) void
regions(const Byte *src, const Byte *raw, Byte *restrict out, int w, int h,
        int left, int top, int fullW, int fullH, const Byte *horizon,
        double x0, double y0, double bw, double bh, int face,
        double depth, double foliage, double back, double lift, double warm,
        double soft, double clarity) {
  for (int j = 0; j < h; j++) {
    const double y = (top+j+.5)/fullH;
    for (int k = 0; k < w; k++) {
      int i = 4*(j*w+k);
      if (!src[i+3]) continue;
      const double x = (left+k+.5)/fullW;
      double center = 0;
      if (bw > 0 && bh > 0) {
        const double dx = (x-x0)/bw-.5, dy = (y-y0)/bh-.5;
        center = unit07((.43-dx*dx-dy*dy)*4.2);
        center *= center*(3-2*center);
      }
      const double r=raw[i],g=raw[i+1],b=raw[i+2];
      double sky=0,green=0;
      if (depth) {
        const double u=clamp(x*40-.5,0,39);
        const int lo=(int)u;
        const double end=horizon[lo]+(horizon[lo<39?lo+1:lo]-horizon[lo])*(u-lo);
        sky=sky07(r,g,b)*unit07((end*.01-y)*23)*(1-center)*depth/100;
      }
      if (foliage)
        green=unit07((g-r+3)/25)*unit07((g-b-6)/32)*unit07((g-23)/32)*(1-center)*foliage/100;
      const double bg=bw>0?(1-center)*back/100:0;
      const double skin=face?center*face07(r,g,b):0;
      if (!(sky||green||bg||skin||clarity)) continue;
      const double l=luminance(src+i), mid=4*(l/255)*(1-l/255);
      double light=mid*(-sky*36+green*18+bg*28+skin*lift*.44);
      const double temp=skin*warm*.22;
      if ((clarity||(skin&&soft)) && j && k && j+1<h && k+1<w) {
        double delta=0, weight=0;
        const int offsets[]={4,-4,4*w,-4*w};
        for (int m=0;m<4;m++){
          const int n=i+offsets[m];
          if (src[n+3]!=src[i+3]) continue;
          const double diff=luminance(src+n)-l, wt=unit07(1-diff*diff/1600);
          delta+=diff*wt;
          weight+=wt;
        }
        const double detail=delta/upper(1,weight);
        const double gain=unit07((__builtin_fabs(detail)-1.5)/4)*clarity*.008*(1-skin);
        light+=clamp(detail*(skin*soft*.008-gain),-8,8)*mid;
      }
      const double sat=sky*.09+green*.12;
      const double cr=light+temp+sat*(src[i]-l), cg=light+sat*(src[i+1]-l), cb=light-temp+sat*(src[i+2]-l);
      const double mix=lower(1,lower(room07(src[i],cr),lower(room07(src[i+1],cg),room07(src[i+2],cb))));
      out[i]=(Byte)__builtin_nearbyint(src[i]+cr*mix);
      out[i+1]=(Byte)__builtin_nearbyint(src[i+1]+cg*mix);
      out[i+2]=(Byte)__builtin_nearbyint(src[i+2]+cb*mix);
    }
  }
}
