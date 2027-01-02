/* 墨 service worker (hosted web app only; never registered inside the APK).
   Two caches:
   * moxie-<version>: the app shell (html, css, js, manifest, icon, fonts.css), installed atomically from the network (cache:'reload'), cache-first.
     skipWaiting + clients.claim: a new version takes over at once; the page shows an "update available" card.
   * moxie-data: the library and the font chunks, which outlive app versions.
       - library/index.json, library/texts/*, library/chant/* (誦經 readings), library/notes/* (the 解說), library/strokes/* (stroke-order chunks, fetched on demand when a stroke-order popup needs the character), fonts.json: stale-while-revalidate (answer from the cache, refresh it in the background);
       - library/fonts/*.woff2 (content-hashed names, each a unicode-range chunk): cache-first, filled at runtime as pages need them.
         A published chunk keeps its name for ever (build.py "stable font chunks"), so an update drops nothing that was cached.
     CORE (the library index and the first chunk of every font) and UI (the chunks holding every interface string) are precached so the first
     offline start works and an update never leaves interface text without its font. MORE (every library text, ...) follows in the background
     after activation (and when the page asks, 'precache-more'): never part of install, skipped with Save-Data. A cached library file or font
     chunk that is unchanged (HASH; the chunk names) is not fetched again by a later release.
   On an update all of library/chant/* is fetched as part of the all-or-nothing step (stageChant); a first install does not depend on them.
   Not cached: the download page (download/), the APK link (cross-origin), apk-www/ and android/ (not part of the app). */
var CACHE = 'moxie-53437c7969';
var DATA = 'moxie-data';
var FILES = [
 "./",
 "apple-touch-icon.png",
 "css/app.css",
 "icon-192.png",
 "icon-512.png",
 "icon.svg",
 "index.html",
 "js/backup.js",
 "js/bai.js",
 "js/chant.js",
 "js/chantdata.js",
 "js/closing.js",
 "js/device.js",
 "js/done.js",
 "js/draw.js",
 "js/export.js",
 "js/form.js",
 "js/gesture.js",
 "js/home.js",
 "js/i18n-en.js",
 "js/i18n-simp.js",
 "js/i18n.js",
 "js/ink.js",
 "js/intro.js",
 "js/layout.js",
 "js/library.js",
 "js/main.js",
 "js/model.js",
 "js/notes.js",
 "js/pdf.js",
 "js/pentest.js",
 "js/pngstream.js",
 "js/practice.js",
 "js/print.js",
 "js/sample.js",
 "js/screens.js",
 "js/settings.js",
 "js/store.js",
 "js/strokepop.js",
 "js/strokes.js",
 "js/text.js",
 "js/update.js",
 "js/util.js",
 "js/works.js",
 "library/fonts/fonts.css",
 "library/fonts/fonts.json",
 "manifest.webmanifest"
];
var CORE = [
 "library/index.json",
 "library/notes/manifest.json",
 "library/strokes/manifest.json",
 "library/chant/amitabha-sutra.json",
 "library/chant/dabei-zhou.json",
 "library/chant/diamond-sutra.json",
 "library/chant/guanyin-pumen.json",
 "library/chant/heart-sutra.json",
 "library/chant/manifest.json",
 "library/chant/rites.json",
 "library/chant/services.json",
 "library/chant/texts/dizang-jing.json",
 "library/chant/texts/sanshi-xinian.json",
 "library/chant/wangsheng-zhou.json",
 "library/notes/afanggong-fu.json",
 "library/notes/ailian-shuo.json",
 "library/notes/amitabha-sutra.json",
 "library/notes/bai/afanggong-fu.json",
 "library/notes/bai/ailian-shuo.json",
 "library/notes/bai/amitabha-sutra.json",
 "library/notes/bai/caigentan.json",
 "library/notes/bai/caoe-bei.json",
 "library/notes/bai/caoguilunzhan.json",
 "library/notes/bai/caoquan-bei.json",
 "library/notes/bai/chenqingbiao.json",
 "library/notes/bai/chuci.json",
 "library/notes/bai/chunye-yan.json",
 "library/notes/bai/chushibiao.json",
 "library/notes/bai/dabei-zhou.json",
 "library/notes/bai/daodejing.json",
 "library/notes/bai/daxue.json",
 "library/notes/bai/diamond-sutra.json",
 "library/notes/bai/diaoguzhanchangwen.json",
 "library/notes/bai/dixiezhongshushu.json",
 "library/notes/bai/dizigui.json",
 "library/notes/bai/dongfangshuo-huazan.json",
 "library/notes/bai/guanyin-pumen.json",
 "library/notes/bai/guiqulai-xi.json",
 "library/notes/bai/gushi-shijiu.json",
 "library/notes/bai/hanshi-tie.json",
 "library/notes/bai/hanwei-yuefu.json",
 "library/notes/bai/heart-sutra.json",
 "library/notes/bai/hou-chibifu.json",
 "library/notes/bai/houchushibiao.json",
 "library/notes/bai/huanggangzhulouji.json",
 "library/notes/bai/jinxuejie.json",
 "library/notes/bai/jishierlangwen.json",
 "library/notes/bai/jiuchenggong.json",
 "library/notes/bai/jizhi-wengao.json",
 "library/notes/bai/lantingji-xu.json",
 "library/notes/bai/leyi-lun.json",
 "library/notes/bai/lingguanzhuanxu.json",
 "library/notes/bai/liuguolun.json",
 "library/notes/bai/loushi-ming.json",
 "library/notes/bai/lunyu.json",
 "library/notes/bai/luoshen-fu.json",
 "library/notes/bai/mashuo.json",
 "library/notes/bai/pianpang-bushou.json",
 "library/notes/bai/qian-chibifu.json",
 "library/notes/bai/qianjiashi.json",
 "library/notes/bai/qianziwen.json",
 "library/notes/bai/qingjing-jing.json",
 "library/notes/bai/qiushengfu.json",
 "library/notes/bai/qiuxingfu.json",
 "library/notes/bai/quanxue.json",
 "library/notes/bai/sanzijing.json",
 "library/notes/bai/shangshumiyuan.json",
 "library/notes/bai/shengjiaoxu.json",
 "library/notes/bai/shesheshe.json",
 "library/notes/bai/shijing.json",
 "library/notes/bai/shishuo.json",
 "library/notes/bai/shizhongshanji.json",
 "library/notes/bai/shupu.json",
 "library/notes/bai/shusu-tie.json",
 "library/notes/bai/songci.json",
 "library/notes/bai/songdongyangmasheng.json",
 "library/notes/bai/songliyuanguipangu.json",
 "library/notes/bai/tangshi.json",
 "library/notes/bai/tangsong-buyi.json",
 "library/notes/bai/taohuayuan-ji.json",
 "library/notes/bai/tengwangge-xu.json",
 "library/notes/bai/wangsheng-zhou.json",
 "library/notes/bai/wuliuxiansheng.json",
 "library/notes/bai/xiangjixuanzhi.json",
 "library/notes/bai/xiaojing.json",
 "library/notes/bai/xiaoshitanji.json",
 "library/notes/bai/xiaoyaoyou.json",
 "library/notes/bai/xuanmita.json",
 "library/notes/bai/yongzi-bafa.json",
 "library/notes/bai/yuanhui.json",
 "library/notes/bai/yuanqu-xiaoling.json",
 "library/notes/bai/yueyanglou-ji.json",
 "library/notes/bai/yugongyishan.json",
 "library/notes/bai/yuzhuyuansishu.json",
 "library/notes/bai/zengguang-xianwen.json",
 "library/notes/bai/zhongyong.json",
 "library/notes/bai/zhuzi-jiaxun.json",
 "library/notes/bai/zoujifengqiwang.json",
 "library/notes/bai/zuiweng-ting-ji.json",
 "library/notes/caigentan.json",
 "library/notes/caoe-bei.json",
 "library/notes/caoguilunzhan.json",
 "library/notes/caoquan-bei.json",
 "library/notes/chenqingbiao.json",
 "library/notes/chuci.json",
 "library/notes/chunye-yan.json",
 "library/notes/chushibiao.json",
 "library/notes/dabei-zhou.json",
 "library/notes/daodejing.json",
 "library/notes/daxue.json",
 "library/notes/diamond-sutra.json",
 "library/notes/diaoguzhanchangwen.json",
 "library/notes/dixiezhongshushu.json",
 "library/notes/dizigui.json",
 "library/notes/dongfangshuo-huazan.json",
 "library/notes/en/afanggong-fu.json",
 "library/notes/en/ailian-shuo.json",
 "library/notes/en/amitabha-sutra.json",
 "library/notes/en/caigentan.json",
 "library/notes/en/caoe-bei.json",
 "library/notes/en/caoguilunzhan.json",
 "library/notes/en/caoquan-bei.json",
 "library/notes/en/chenqingbiao.json",
 "library/notes/en/chuci.json",
 "library/notes/en/chunye-yan.json",
 "library/notes/en/chushibiao.json",
 "library/notes/en/dabei-zhou.json",
 "library/notes/en/daodejing.json",
 "library/notes/en/daxue.json",
 "library/notes/en/diamond-sutra.json",
 "library/notes/en/diaoguzhanchangwen.json",
 "library/notes/en/dixiezhongshushu.json",
 "library/notes/en/dizigui.json",
 "library/notes/en/dongfangshuo-huazan.json",
 "library/notes/en/guanyin-pumen.json",
 "library/notes/en/guiqulai-xi.json",
 "library/notes/en/gushi-shijiu.json",
 "library/notes/en/hanshi-tie.json",
 "library/notes/en/hanwei-yuefu.json",
 "library/notes/en/heart-sutra.json",
 "library/notes/en/hou-chibifu.json",
 "library/notes/en/houchushibiao.json",
 "library/notes/en/huanggangzhulouji.json",
 "library/notes/en/jinxuejie.json",
 "library/notes/en/jishierlangwen.json",
 "library/notes/en/jiuchenggong.json",
 "library/notes/en/jizhi-wengao.json",
 "library/notes/en/lantingji-xu.json",
 "library/notes/en/leyi-lun.json",
 "library/notes/en/lingguanzhuanxu.json",
 "library/notes/en/liuguolun.json",
 "library/notes/en/loushi-ming.json",
 "library/notes/en/lunyu.json",
 "library/notes/en/luoshen-fu.json",
 "library/notes/en/mashuo.json",
 "library/notes/en/pianpang-bushou.json",
 "library/notes/en/qian-chibifu.json",
 "library/notes/en/qianjiashi.json",
 "library/notes/en/qianziwen.json",
 "library/notes/en/qingjing-jing.json",
 "library/notes/en/qiushengfu.json",
 "library/notes/en/qiuxingfu.json",
 "library/notes/en/quanxue.json",
 "library/notes/en/sanzijing.json",
 "library/notes/en/shangshumiyuan.json",
 "library/notes/en/shengjiaoxu.json",
 "library/notes/en/shesheshe.json",
 "library/notes/en/shijing.json",
 "library/notes/en/shishuo.json",
 "library/notes/en/shizhongshanji.json",
 "library/notes/en/shupu.json",
 "library/notes/en/shusu-tie.json",
 "library/notes/en/songci.json",
 "library/notes/en/songdongyangmasheng.json",
 "library/notes/en/songliyuanguipangu.json",
 "library/notes/en/tangshi.json",
 "library/notes/en/tangsong-buyi.json",
 "library/notes/en/taohuayuan-ji.json",
 "library/notes/en/tengwangge-xu.json",
 "library/notes/en/wangsheng-zhou.json",
 "library/notes/en/wuliuxiansheng.json",
 "library/notes/en/xiangjixuanzhi.json",
 "library/notes/en/xiaojing.json",
 "library/notes/en/xiaoshitanji.json",
 "library/notes/en/xiaoyaoyou.json",
 "library/notes/en/xuanmita.json",
 "library/notes/en/yongzi-bafa.json",
 "library/notes/en/yuanhui.json",
 "library/notes/en/yuanqu-xiaoling.json",
 "library/notes/en/yueyanglou-ji.json",
 "library/notes/en/yugongyishan.json",
 "library/notes/en/yuzhuyuansishu.json",
 "library/notes/en/zengguang-xianwen.json",
 "library/notes/en/zhongyong.json",
 "library/notes/en/zhuzi-jiaxun.json",
 "library/notes/en/zoujifengqiwang.json",
 "library/notes/en/zuiweng-ting-ji.json",
 "library/notes/guanyin-pumen.json",
 "library/notes/guiqulai-xi.json",
 "library/notes/gushi-shijiu.json",
 "library/notes/hanshi-tie.json",
 "library/notes/hanwei-yuefu.json",
 "library/notes/heart-sutra.json",
 "library/notes/hou-chibifu.json",
 "library/notes/houchushibiao.json",
 "library/notes/huanggangzhulouji.json",
 "library/notes/jinxuejie.json",
 "library/notes/jishierlangwen.json",
 "library/notes/jiuchenggong.json",
 "library/notes/jizhi-wengao.json",
 "library/notes/lantingji-xu.json",
 "library/notes/leyi-lun.json",
 "library/notes/lingguanzhuanxu.json",
 "library/notes/liuguolun.json",
 "library/notes/loushi-ming.json",
 "library/notes/lunyu.json",
 "library/notes/luoshen-fu.json",
 "library/notes/mashuo.json",
 "library/notes/pianpang-bushou.json",
 "library/notes/qian-chibifu.json",
 "library/notes/qianjiashi.json",
 "library/notes/qianziwen.json",
 "library/notes/qingjing-jing.json",
 "library/notes/qiushengfu.json",
 "library/notes/qiuxingfu.json",
 "library/notes/quanxue.json",
 "library/notes/sanzijing.json",
 "library/notes/shangshumiyuan.json",
 "library/notes/shengjiaoxu.json",
 "library/notes/shesheshe.json",
 "library/notes/shijing.json",
 "library/notes/shishuo.json",
 "library/notes/shizhongshanji.json",
 "library/notes/shupu.json",
 "library/notes/shusu-tie.json",
 "library/notes/songci.json",
 "library/notes/songdongyangmasheng.json",
 "library/notes/songliyuanguipangu.json",
 "library/notes/tangshi.json",
 "library/notes/tangsong-buyi.json",
 "library/notes/taohuayuan-ji.json",
 "library/notes/tengwangge-xu.json",
 "library/notes/wangsheng-zhou.json",
 "library/notes/wuliuxiansheng.json",
 "library/notes/xiangjixuanzhi.json",
 "library/notes/xiaojing.json",
 "library/notes/xiaoshitanji.json",
 "library/notes/xiaoyaoyou.json",
 "library/notes/xuanmita.json",
 "library/notes/yongzi-bafa.json",
 "library/notes/yuanhui.json",
 "library/notes/yuanqu-xiaoling.json",
 "library/notes/yueyanglou-ji.json",
 "library/notes/yugongyishan.json",
 "library/notes/yuzhuyuansishu.json",
 "library/notes/zengguang-xianwen.json",
 "library/notes/zhongyong.json",
 "library/notes/zhuzi-jiaxun.json",
 "library/notes/zoujifengqiwang.json",
 "library/notes/zuiweng-ting-ji.json",
 "library/fonts/MoKaiSC-00-f3214ba3.woff2",
 "library/fonts/MoKaiTC-00-255ea208.woff2",
 "library/fonts/MoMaShan-00-a518d032.woff2",
 "library/fonts/MoTWKai-00-0507d88c.woff2",
 "library/fonts/MoUKaiSC-92-7f62a590.woff2",
 "library/fonts/MoUKaiTC-91-89198f51.woff2"
];
var FONTS = [
 "library/fonts/MoKaiSC-00-f3214ba3.woff2",
 "library/fonts/MoKaiSC-01-bac9653c.woff2",
 "library/fonts/MoKaiSC-02-319be5f9.woff2",
 "library/fonts/MoKaiSC-03-0b38977a.woff2",
 "library/fonts/MoKaiSC-04-7ea3c098.woff2",
 "library/fonts/MoKaiSC-05-aa412367.woff2",
 "library/fonts/MoKaiSC-06-52deb0e8.woff2",
 "library/fonts/MoKaiSC-07-ef8da8fd.woff2",
 "library/fonts/MoKaiSC-08-1f653ba4.woff2",
 "library/fonts/MoKaiSC-09-b916617a.woff2",
 "library/fonts/MoKaiSC-10-66b578ad.woff2",
 "library/fonts/MoKaiSC-11-7a2fb6b8.woff2",
 "library/fonts/MoKaiSC-12-149dc437.woff2",
 "library/fonts/MoKaiSC-13-19dd1498.woff2",
 "library/fonts/MoKaiSC-14-0096d130.woff2",
 "library/fonts/MoKaiSC-15-bb15e4ec.woff2",
 "library/fonts/MoKaiSC-16-d458fa17.woff2",
 "library/fonts/MoKaiSC-17-9f8ebd3b.woff2",
 "library/fonts/MoKaiSC-18-eb33c86a.woff2",
 "library/fonts/MoKaiSC-19-392a6e63.woff2",
 "library/fonts/MoKaiSC-20-ed5f0984.woff2",
 "library/fonts/MoKaiSC-21-8f284564.woff2",
 "library/fonts/MoKaiSC-22-fbbac209.woff2",
 "library/fonts/MoKaiSC-23-38e6107d.woff2",
 "library/fonts/MoKaiSC-24-48aa66c1.woff2",
 "library/fonts/MoKaiSC-25-2a9c54e4.woff2",
 "library/fonts/MoKaiSC-26-b5bab7fd.woff2",
 "library/fonts/MoKaiTC-00-255ea208.woff2",
 "library/fonts/MoKaiTC-01-fd4eb919.woff2",
 "library/fonts/MoKaiTC-02-6a6ce86b.woff2",
 "library/fonts/MoKaiTC-03-12cc2434.woff2",
 "library/fonts/MoKaiTC-04-1b2ad931.woff2",
 "library/fonts/MoKaiTC-05-b5b9f98a.woff2",
 "library/fonts/MoKaiTC-06-5e743811.woff2",
 "library/fonts/MoKaiTC-07-5a6a5d4f.woff2",
 "library/fonts/MoKaiTC-08-ae74e6ea.woff2",
 "library/fonts/MoKaiTC-09-87438e37.woff2",
 "library/fonts/MoKaiTC-10-5c50c6fa.woff2",
 "library/fonts/MoKaiTC-11-ea04db35.woff2",
 "library/fonts/MoKaiTC-12-e99e7ea8.woff2",
 "library/fonts/MoKaiTC-13-078af9ba.woff2",
 "library/fonts/MoKaiTC-14-515218ba.woff2",
 "library/fonts/MoKaiTC-15-f31746ea.woff2",
 "library/fonts/MoKaiTC-16-4907fefa.woff2",
 "library/fonts/MoKaiTC-17-ad5db45f.woff2",
 "library/fonts/MoKaiTC-18-7ed4d341.woff2",
 "library/fonts/MoKaiTC-19-06d4241f.woff2",
 "library/fonts/MoKaiTC-20-61b5c1d9.woff2",
 "library/fonts/MoKaiTC-21-45bd8ad4.woff2",
 "library/fonts/MoKaiTC-22-6fb42da0.woff2",
 "library/fonts/MoKaiTC-23-5efc991d.woff2",
 "library/fonts/MoKaiTC-24-07d89443.woff2",
 "library/fonts/MoKaiTC-25-3064d7f1.woff2",
 "library/fonts/MoKaiTC-26-2c5a1c50.woff2",
 "library/fonts/MoKaiTC-27-04ee85a0.woff2",
 "library/fonts/MoKaiTC-28-2962303f.woff2",
 "library/fonts/MoKaiTC-29-ce9428fc.woff2",
 "library/fonts/MoKaiTC-30-4e1d8e3c.woff2",
 "library/fonts/MoKaiTC-31-6d418866.woff2",
 "library/fonts/MoKaiTC-32-85506f26.woff2",
 "library/fonts/MoKaiTC-33-176bd12a.woff2",
 "library/fonts/MoMaShan-00-a518d032.woff2",
 "library/fonts/MoMaShan-01-caa1bd60.woff2",
 "library/fonts/MoMaShan-02-7187faf1.woff2",
 "library/fonts/MoMaShan-03-019ecc55.woff2",
 "library/fonts/MoMaShan-04-4cbf348a.woff2",
 "library/fonts/MoMaShan-05-fcf1d085.woff2",
 "library/fonts/MoMaShan-06-ce99d05a.woff2",
 "library/fonts/MoMaShan-07-f5eefeb2.woff2",
 "library/fonts/MoMaShan-08-e347b00e.woff2",
 "library/fonts/MoMaShan-09-217d5a46.woff2",
 "library/fonts/MoMaShan-10-aa5100d5.woff2",
 "library/fonts/MoMaShan-11-7fdbaa32.woff2",
 "library/fonts/MoMaShan-12-58ac76bd.woff2",
 "library/fonts/MoMaShan-13-1027feb1.woff2",
 "library/fonts/MoMaShan-14-b156c446.woff2",
 "library/fonts/MoMaShan-15-1f42e110.woff2",
 "library/fonts/MoMaShan-16-cca9bb48.woff2",
 "library/fonts/MoMaShan-17-87b528d5.woff2",
 "library/fonts/MoMaShan-18-8f672ade.woff2",
 "library/fonts/MoMaShan-19-0e6716e7.woff2",
 "library/fonts/MoMaShan-20-33168c0b.woff2",
 "library/fonts/MoMaShan-21-23e33696.woff2",
 "library/fonts/MoMaShan-22-6f00072c.woff2",
 "library/fonts/MoMaShan-23-e22bafc8.woff2",
 "library/fonts/MoMaShan-24-0a514118.woff2",
 "library/fonts/MoMaShan-25-a24bf184.woff2",
 "library/fonts/MoMaShan-26-d2d1d1e1.woff2",
 "library/fonts/MoMaShan-27-4c06f5b5.woff2",
 "library/fonts/MoMaShan-28-ab553c2f.woff2",
 "library/fonts/MoMaShan-29-65d27fc5.woff2",
 "library/fonts/MoMaShan-30-b8e4fd80.woff2",
 "library/fonts/MoMaShan-31-b8709333.woff2",
 "library/fonts/MoMaShan-32-de9b1e59.woff2",
 "library/fonts/MoMaShan-33-b64a9645.woff2",
 "library/fonts/MoMaShan-34-7d32336e.woff2",
 "library/fonts/MoMaShan-35-1d46c2a7.woff2",
 "library/fonts/MoMaShan-36-4608e095.woff2",
 "library/fonts/MoTWKai-00-0507d88c.woff2",
 "library/fonts/MoTWKai-01-86ec06d0.woff2",
 "library/fonts/MoTWKai-02-59ee18d6.woff2",
 "library/fonts/MoTWKai-03-9d11216d.woff2",
 "library/fonts/MoTWKai-04-0eb82e30.woff2",
 "library/fonts/MoTWKai-05-e293c844.woff2",
 "library/fonts/MoTWKai-06-f6d70540.woff2",
 "library/fonts/MoTWKai-07-281a1125.woff2",
 "library/fonts/MoTWKai-08-d7d5276c.woff2",
 "library/fonts/MoTWKai-09-4f09df59.woff2",
 "library/fonts/MoTWKai-10-7ae59c78.woff2",
 "library/fonts/MoTWKai-11-1545bf9b.woff2",
 "library/fonts/MoTWKai-12-2a88137f.woff2",
 "library/fonts/MoTWKai-13-41ec63e4.woff2",
 "library/fonts/MoTWKai-14-6af67784.woff2",
 "library/fonts/MoTWKai-15-27dc4b3e.woff2",
 "library/fonts/MoTWKai-16-137862ac.woff2",
 "library/fonts/MoTWKai-17-6704344f.woff2",
 "library/fonts/MoTWKai-18-d48a7634.woff2",
 "library/fonts/MoTWKai-19-94c49de7.woff2",
 "library/fonts/MoTWKai-20-df9ee6f4.woff2",
 "library/fonts/MoTWKai-21-21eebbae.woff2",
 "library/fonts/MoTWKai-22-7c13e862.woff2",
 "library/fonts/MoTWKai-23-8de0f76e.woff2",
 "library/fonts/MoTWKai-24-4bb62ea7.woff2",
 "library/fonts/MoTWKai-25-bf810afb.woff2",
 "library/fonts/MoTWKai-26-2e27ff15.woff2",
 "library/fonts/MoTWKai-27-db6dcb1d.woff2",
 "library/fonts/MoTWKai-28-864feaa4.woff2",
 "library/fonts/MoTWKai-29-88572387.woff2",
 "library/fonts/MoTWKai-30-957c16dc.woff2",
 "library/fonts/MoTWKai-31-55dca262.woff2",
 "library/fonts/MoTWKai-32-919ee496.woff2",
 "library/fonts/MoTWKai-33-09228269.woff2",
 "library/fonts/MoTWKai-34-9decb809.woff2",
 "library/fonts/MoTWKai-35-e41b5a98.woff2",
 "library/fonts/MoTWKai-36-c78e24b3.woff2",
 "library/fonts/MoTWKai-37-a079d9cb.woff2",
 "library/fonts/MoTWKai-38-460c9833.woff2",
 "library/fonts/MoTWKai-39-fd9896c8.woff2",
 "library/fonts/MoTWKai-40-7250d011.woff2",
 "library/fonts/MoTWKai-41-d359816d.woff2",
 "library/fonts/MoTWKai-42-6961428e.woff2",
 "library/fonts/MoTWKai-43-eea3291f.woff2",
 "library/fonts/MoTWKai-44-74c2e980.woff2",
 "library/fonts/MoTWKai-45-ccde9500.woff2",
 "library/fonts/MoTWKai-46-c431bdcf.woff2",
 "library/fonts/MoTWKai-47-329e6044.woff2",
 "library/fonts/MoTWKai-48-c2a6e377.woff2",
 "library/fonts/MoTWKai-49-e74a4b8d.woff2",
 "library/fonts/MoTWKai-50-cadfd244.woff2",
 "library/fonts/MoTWKai-51-6384817a.woff2",
 "library/fonts/MoTWKai-52-a5a4ea0f.woff2",
 "library/fonts/MoTWKai-53-a8c2f4c4.woff2",
 "library/fonts/MoTWKai-54-dfa45a86.woff2",
 "library/fonts/MoTWKai-55-014b1e60.woff2",
 "library/fonts/MoTWKai-56-57045acb.woff2",
 "library/fonts/MoTWKai-57-4a3af03a.woff2",
 "library/fonts/MoTWKai-58-381a6a3f.woff2",
 "library/fonts/MoTWKai-59-783b8939.woff2",
 "library/fonts/MoTWKai-60-d94b2309.woff2",
 "library/fonts/MoTWKai-61-410c3b5b.woff2",
 "library/fonts/MoTWKai-62-9de059e1.woff2",
 "library/fonts/MoTWKai-63-d2274b5d.woff2",
 "library/fonts/MoTWKai-64-64869023.woff2",
 "library/fonts/MoTWKai-65-86b35b4a.woff2",
 "library/fonts/MoUKaiSC-00-42007839.woff2",
 "library/fonts/MoUKaiSC-01-59c4b7c5.woff2",
 "library/fonts/MoUKaiSC-02-1ee7bb46.woff2",
 "library/fonts/MoUKaiSC-03-df2c8d50.woff2",
 "library/fonts/MoUKaiSC-04-868f8525.woff2",
 "library/fonts/MoUKaiSC-05-c34f25d3.woff2",
 "library/fonts/MoUKaiSC-06-9485c288.woff2",
 "library/fonts/MoUKaiSC-07-12a08e6e.woff2",
 "library/fonts/MoUKaiSC-08-cb7392a6.woff2",
 "library/fonts/MoUKaiSC-09-b971c474.woff2",
 "library/fonts/MoUKaiSC-10-3216c4b3.woff2",
 "library/fonts/MoUKaiSC-11-61ceaf9a.woff2",
 "library/fonts/MoUKaiSC-12-6b5d6352.woff2",
 "library/fonts/MoUKaiSC-13-bf7dfabe.woff2",
 "library/fonts/MoUKaiSC-14-8e2ceba2.woff2",
 "library/fonts/MoUKaiSC-15-adab4560.woff2",
 "library/fonts/MoUKaiSC-16-ca0e36c9.woff2",
 "library/fonts/MoUKaiSC-17-845caf3e.woff2",
 "library/fonts/MoUKaiSC-18-120739c5.woff2",
 "library/fonts/MoUKaiSC-19-7c02b45d.woff2",
 "library/fonts/MoUKaiSC-20-4009edc6.woff2",
 "library/fonts/MoUKaiSC-21-649520c2.woff2",
 "library/fonts/MoUKaiSC-22-05f77c48.woff2",
 "library/fonts/MoUKaiSC-23-1b24342f.woff2",
 "library/fonts/MoUKaiSC-24-70933979.woff2",
 "library/fonts/MoUKaiSC-25-e4569d5a.woff2",
 "library/fonts/MoUKaiSC-26-969c0103.woff2",
 "library/fonts/MoUKaiSC-27-d62ffee0.woff2",
 "library/fonts/MoUKaiSC-28-d983f98c.woff2",
 "library/fonts/MoUKaiSC-29-ec0e3648.woff2",
 "library/fonts/MoUKaiSC-30-180deef4.woff2",
 "library/fonts/MoUKaiSC-31-4bdf167a.woff2",
 "library/fonts/MoUKaiSC-32-aed8f660.woff2",
 "library/fonts/MoUKaiSC-33-a0cc2420.woff2",
 "library/fonts/MoUKaiSC-34-fefaadd7.woff2",
 "library/fonts/MoUKaiSC-35-c343218e.woff2",
 "library/fonts/MoUKaiSC-36-d2cfab65.woff2",
 "library/fonts/MoUKaiSC-37-fc0237ed.woff2",
 "library/fonts/MoUKaiSC-38-aa43b632.woff2",
 "library/fonts/MoUKaiSC-39-0efcfd55.woff2",
 "library/fonts/MoUKaiSC-40-b86af221.woff2",
 "library/fonts/MoUKaiSC-41-4d333a52.woff2",
 "library/fonts/MoUKaiSC-42-a11c8c17.woff2",
 "library/fonts/MoUKaiSC-43-0fbf0cc9.woff2",
 "library/fonts/MoUKaiSC-44-97e4cd28.woff2",
 "library/fonts/MoUKaiSC-45-740c206d.woff2",
 "library/fonts/MoUKaiSC-46-bd5af2b4.woff2",
 "library/fonts/MoUKaiSC-47-eef73642.woff2",
 "library/fonts/MoUKaiSC-48-9587ca9e.woff2",
 "library/fonts/MoUKaiSC-49-f3b6801e.woff2",
 "library/fonts/MoUKaiSC-50-4e17ba2d.woff2",
 "library/fonts/MoUKaiSC-51-3058e165.woff2",
 "library/fonts/MoUKaiSC-52-7b949353.woff2",
 "library/fonts/MoUKaiSC-53-115edcfe.woff2",
 "library/fonts/MoUKaiSC-54-737a5af4.woff2",
 "library/fonts/MoUKaiSC-55-3a375558.woff2",
 "library/fonts/MoUKaiSC-56-ef321bdc.woff2",
 "library/fonts/MoUKaiSC-57-d536b1b6.woff2",
 "library/fonts/MoUKaiSC-58-04fea6a3.woff2",
 "library/fonts/MoUKaiSC-59-81377534.woff2",
 "library/fonts/MoUKaiSC-60-c62d855a.woff2",
 "library/fonts/MoUKaiSC-61-dd4286ad.woff2",
 "library/fonts/MoUKaiSC-62-36a7442a.woff2",
 "library/fonts/MoUKaiSC-63-803e574b.woff2",
 "library/fonts/MoUKaiSC-64-313d0524.woff2",
 "library/fonts/MoUKaiSC-65-386fc149.woff2",
 "library/fonts/MoUKaiSC-66-49d53ef6.woff2",
 "library/fonts/MoUKaiSC-67-a1bb5ee9.woff2",
 "library/fonts/MoUKaiSC-68-a35f8f13.woff2",
 "library/fonts/MoUKaiSC-69-873ab8c0.woff2",
 "library/fonts/MoUKaiSC-70-3aa14cd0.woff2",
 "library/fonts/MoUKaiSC-71-aee8aae3.woff2",
 "library/fonts/MoUKaiSC-72-5dfc3498.woff2",
 "library/fonts/MoUKaiSC-73-9b3479df.woff2",
 "library/fonts/MoUKaiSC-74-299cf292.woff2",
 "library/fonts/MoUKaiSC-75-58d58ca6.woff2",
 "library/fonts/MoUKaiSC-76-14137128.woff2",
 "library/fonts/MoUKaiSC-77-50c583b0.woff2",
 "library/fonts/MoUKaiSC-78-43202173.woff2",
 "library/fonts/MoUKaiSC-79-bd5e5b53.woff2",
 "library/fonts/MoUKaiSC-80-7a57da2e.woff2",
 "library/fonts/MoUKaiSC-81-7f8b486f.woff2",
 "library/fonts/MoUKaiSC-82-1c87ecdf.woff2",
 "library/fonts/MoUKaiSC-83-929a1ea3.woff2",
 "library/fonts/MoUKaiSC-84-3d1d7fea.woff2",
 "library/fonts/MoUKaiSC-85-a3b04639.woff2",
 "library/fonts/MoUKaiSC-86-140e6568.woff2",
 "library/fonts/MoUKaiSC-87-37290385.woff2",
 "library/fonts/MoUKaiSC-88-ec5c36a2.woff2",
 "library/fonts/MoUKaiSC-89-fad8403e.woff2",
 "library/fonts/MoUKaiSC-90-6205626d.woff2",
 "library/fonts/MoUKaiSC-91-a3c7b9a3.woff2",
 "library/fonts/MoUKaiSC-92-7f62a590.woff2",
 "library/fonts/MoUKaiSC-93-d3eb666e.woff2",
 "library/fonts/MoUKaiSC-94-a268f6e4.woff2",
 "library/fonts/MoUKaiSC-95-eee60a54.woff2",
 "library/fonts/MoUKaiSC-96-82cd3a72.woff2",
 "library/fonts/MoUKaiSC-97-3978aeb2.woff2",
 "library/fonts/MoUKaiSC-98-bb24fd34.woff2",
 "library/fonts/MoUKaiTC-00-b6eb50b3.woff2",
 "library/fonts/MoUKaiTC-01-7cb7786c.woff2",
 "library/fonts/MoUKaiTC-02-6b31898c.woff2",
 "library/fonts/MoUKaiTC-03-84e57b54.woff2",
 "library/fonts/MoUKaiTC-04-41362e12.woff2",
 "library/fonts/MoUKaiTC-05-a1256d3d.woff2",
 "library/fonts/MoUKaiTC-06-365aac7f.woff2",
 "library/fonts/MoUKaiTC-07-782aeb5c.woff2",
 "library/fonts/MoUKaiTC-08-56ff74f4.woff2",
 "library/fonts/MoUKaiTC-09-b1131569.woff2",
 "library/fonts/MoUKaiTC-10-1db1c5da.woff2",
 "library/fonts/MoUKaiTC-11-a51ffdfc.woff2",
 "library/fonts/MoUKaiTC-12-8baa990a.woff2",
 "library/fonts/MoUKaiTC-13-f6a8f3ca.woff2",
 "library/fonts/MoUKaiTC-14-6bb25179.woff2",
 "library/fonts/MoUKaiTC-15-1ff851e7.woff2",
 "library/fonts/MoUKaiTC-16-cc2cd2f3.woff2",
 "library/fonts/MoUKaiTC-17-5fa31882.woff2",
 "library/fonts/MoUKaiTC-18-7f27347d.woff2",
 "library/fonts/MoUKaiTC-19-9fbe0835.woff2",
 "library/fonts/MoUKaiTC-20-26923f6c.woff2",
 "library/fonts/MoUKaiTC-21-5260f0a0.woff2",
 "library/fonts/MoUKaiTC-22-246b7d32.woff2",
 "library/fonts/MoUKaiTC-23-940ab5bb.woff2",
 "library/fonts/MoUKaiTC-24-16fe6603.woff2",
 "library/fonts/MoUKaiTC-25-746205ad.woff2",
 "library/fonts/MoUKaiTC-26-81bc9a3e.woff2",
 "library/fonts/MoUKaiTC-27-a097029d.woff2",
 "library/fonts/MoUKaiTC-28-01b441dd.woff2",
 "library/fonts/MoUKaiTC-29-6f5902d7.woff2",
 "library/fonts/MoUKaiTC-30-f57fc146.woff2",
 "library/fonts/MoUKaiTC-31-fa3f11f3.woff2",
 "library/fonts/MoUKaiTC-32-610b0ff8.woff2",
 "library/fonts/MoUKaiTC-33-deccf00b.woff2",
 "library/fonts/MoUKaiTC-34-36912de2.woff2",
 "library/fonts/MoUKaiTC-35-b04cfbc9.woff2",
 "library/fonts/MoUKaiTC-36-6ec4bb50.woff2",
 "library/fonts/MoUKaiTC-37-ebc1bfc6.woff2",
 "library/fonts/MoUKaiTC-38-5d7d624f.woff2",
 "library/fonts/MoUKaiTC-39-5bd428e3.woff2",
 "library/fonts/MoUKaiTC-40-18dd2f4d.woff2",
 "library/fonts/MoUKaiTC-41-0476e5d2.woff2",
 "library/fonts/MoUKaiTC-42-fe2f4d53.woff2",
 "library/fonts/MoUKaiTC-43-098ab2f9.woff2",
 "library/fonts/MoUKaiTC-44-2359c341.woff2",
 "library/fonts/MoUKaiTC-45-ee74c07d.woff2",
 "library/fonts/MoUKaiTC-46-264d961f.woff2",
 "library/fonts/MoUKaiTC-47-a577f0a9.woff2",
 "library/fonts/MoUKaiTC-48-ca02cb46.woff2",
 "library/fonts/MoUKaiTC-49-79140821.woff2",
 "library/fonts/MoUKaiTC-50-723a674d.woff2",
 "library/fonts/MoUKaiTC-51-7059b5aa.woff2",
 "library/fonts/MoUKaiTC-52-0fb20a66.woff2",
 "library/fonts/MoUKaiTC-53-0a3ee688.woff2",
 "library/fonts/MoUKaiTC-54-aad9d1e7.woff2",
 "library/fonts/MoUKaiTC-55-5cb2c7ce.woff2",
 "library/fonts/MoUKaiTC-56-fe7db704.woff2",
 "library/fonts/MoUKaiTC-57-fa7ab9e3.woff2",
 "library/fonts/MoUKaiTC-58-117e6d74.woff2",
 "library/fonts/MoUKaiTC-59-d5e39aca.woff2",
 "library/fonts/MoUKaiTC-60-a027e45c.woff2",
 "library/fonts/MoUKaiTC-61-2a65b80c.woff2",
 "library/fonts/MoUKaiTC-62-40cf4ead.woff2",
 "library/fonts/MoUKaiTC-63-3b9905a6.woff2",
 "library/fonts/MoUKaiTC-64-29604871.woff2",
 "library/fonts/MoUKaiTC-65-df65c224.woff2",
 "library/fonts/MoUKaiTC-66-fe24a8ec.woff2",
 "library/fonts/MoUKaiTC-67-817764d4.woff2",
 "library/fonts/MoUKaiTC-68-e0f1e385.woff2",
 "library/fonts/MoUKaiTC-69-ba3d2d46.woff2",
 "library/fonts/MoUKaiTC-70-f54dd2ea.woff2",
 "library/fonts/MoUKaiTC-71-b1618bfe.woff2",
 "library/fonts/MoUKaiTC-72-848ea2e6.woff2",
 "library/fonts/MoUKaiTC-73-0ec8c102.woff2",
 "library/fonts/MoUKaiTC-74-4a944800.woff2",
 "library/fonts/MoUKaiTC-75-40a7cf04.woff2",
 "library/fonts/MoUKaiTC-76-09914343.woff2",
 "library/fonts/MoUKaiTC-77-f4e688f3.woff2",
 "library/fonts/MoUKaiTC-78-2aa14d0b.woff2",
 "library/fonts/MoUKaiTC-79-c6739bff.woff2",
 "library/fonts/MoUKaiTC-80-9a23ce9a.woff2",
 "library/fonts/MoUKaiTC-81-1b2b0c08.woff2",
 "library/fonts/MoUKaiTC-82-06ffad5f.woff2",
 "library/fonts/MoUKaiTC-83-31fa2c42.woff2",
 "library/fonts/MoUKaiTC-84-8be7a94b.woff2",
 "library/fonts/MoUKaiTC-85-d24cfa61.woff2",
 "library/fonts/MoUKaiTC-86-5de9a710.woff2",
 "library/fonts/MoUKaiTC-87-81f22836.woff2",
 "library/fonts/MoUKaiTC-88-19402787.woff2",
 "library/fonts/MoUKaiTC-89-1675508b.woff2",
 "library/fonts/MoUKaiTC-90-c36cd35e.woff2",
 "library/fonts/MoUKaiTC-91-89198f51.woff2",
 "library/fonts/MoUKaiTC-92-40808d09.woff2",
 "library/fonts/MoUKaiTC-93-b19d3def.woff2",
 "library/fonts/MoUKaiTC-94-b02cdcce.woff2",
 "library/fonts/MoUKaiTC-95-24b5ad67.woff2",
 "library/fonts/MoUKaiTC-96-73a8730a.woff2",
 "library/fonts/MoUKaiTC-97-75993cd2.woff2",
 "library/fonts/MoUKaiTC-98-2cf55efd.woff2"
];
var UI = [
 "library/fonts/MoUKaiSC-92-7f62a590.woff2",
 "library/fonts/MoUKaiSC-93-d3eb666e.woff2",
 "library/fonts/MoUKaiSC-94-a268f6e4.woff2",
 "library/fonts/MoUKaiSC-95-eee60a54.woff2",
 "library/fonts/MoUKaiSC-97-3978aeb2.woff2",
 "library/fonts/MoUKaiTC-91-89198f51.woff2",
 "library/fonts/MoUKaiTC-92-40808d09.woff2",
 "library/fonts/MoUKaiTC-93-b19d3def.woff2",
 "library/fonts/MoUKaiTC-94-b02cdcce.woff2",
 "library/fonts/MoUKaiTC-95-24b5ad67.woff2",
 "library/fonts/MoUKaiTC-97-75993cd2.woff2"
];
var MORE = ["library/fonts/fonts.json","library/texts/afanggong-fu.json","library/texts/ailian-shuo.json","library/texts/amitabha-sutra.json","library/texts/bihua-lizi.json","library/texts/caigentan.json","library/texts/caoe-bei.json","library/texts/caoguilunzhan.json","library/texts/caoquan-bei.json","library/texts/changyong-zi.json","library/texts/chenqingbiao.json","library/texts/chuci.json","library/texts/chunye-yan.json","library/texts/chushibiao.json","library/texts/dabei-zhou.json","library/texts/daodejing.json","library/texts/daxue.json","library/texts/diamond-sutra.json","library/texts/diaoguzhanchangwen.json","library/texts/dixiezhongshushu.json","library/texts/dizigui.json","library/texts/dongfangshuo-huazan.json","library/texts/guanyin-pumen.json","library/texts/guiqulai-xi.json","library/texts/gushi-shijiu.json","library/texts/hanshi-tie.json","library/texts/hanwei-yuefu.json","library/texts/heart-sutra.json","library/texts/hou-chibifu.json","library/texts/houchushibiao.json","library/texts/huanggangzhulouji.json","library/texts/jichu-cihui.json","library/texts/jinxuejie.json","library/texts/jishierlangwen.json","library/texts/jiuchenggong.json","library/texts/jizhi-wengao.json","library/texts/lantingji-xu.json","library/texts/leyi-lun.json","library/texts/lingguanzhuanxu.json","library/texts/liuguolun.json","library/texts/loushi-ming.json","library/texts/lunyu.json","library/texts/luoshen-fu.json","library/texts/mashuo.json","library/texts/pianpang-bushou.json","library/texts/qian-chibifu.json","library/texts/qianjiashi.json","library/texts/qianziwen.json","library/texts/qingjing-jing.json","library/texts/qiushengfu.json","library/texts/qiuxingfu.json","library/texts/quanxue.json","library/texts/sanzijing.json","library/texts/shangshumiyuan.json","library/texts/shengjiaoxu.json","library/texts/shesheshe.json","library/texts/shijing.json","library/texts/shishuo.json","library/texts/shizhongshanji.json","library/texts/shupu.json","library/texts/shusu-tie.json","library/texts/songci.json","library/texts/songdongyangmasheng.json","library/texts/songliyuanguipangu.json","library/texts/tangshi.json","library/texts/tangsong-buyi.json","library/texts/taohuayuan-ji.json","library/texts/tengwangge-xu.json","library/texts/wangsheng-zhou.json","library/texts/wuliuxiansheng.json","library/texts/xiangjixuanzhi.json","library/texts/xiaojing.json","library/texts/xiaoshitanji.json","library/texts/xiaoyaoyou.json","library/texts/xuanmita.json","library/texts/yongzi-bafa.json","library/texts/yuanhui.json","library/texts/yuanqu-xiaoling.json","library/texts/yueyanglou-ji.json","library/texts/yugongyishan.json","library/texts/yuzhuyuansishu.json","library/texts/zengguang-xianwen.json","library/texts/zhongyong.json","library/texts/zhuzi-jiaxun.json","library/texts/zoujifengqiwang.json","library/texts/zuiweng-ting-ji.json","library/fonts/MoKaiSC-25-2a9c54e4.woff2","library/fonts/MoKaiSC-26-b5bab7fd.woff2","library/fonts/MoKaiTC-31-6d418866.woff2","library/fonts/MoKaiTC-32-85506f26.woff2","library/fonts/MoKaiTC-33-176bd12a.woff2","library/fonts/MoTWKai-65-86b35b4a.woff2","library/fonts/MoUKaiSC-96-82cd3a72.woff2","library/fonts/MoUKaiSC-98-bb24fd34.woff2","library/fonts/MoUKaiTC-96-73a8730a.woff2","library/fonts/MoUKaiTC-98-2cf55efd.woff2"];
var HASH = {"chant/amitabha-sutra.json":"379cd0bf98a9db3871cf357e720e355ed4156c51","chant/dabei-zhou.json":"86c00f0fe971bde2c88c83d445944da56107a322","chant/diamond-sutra.json":"106aec100b2ca3f77cc1755aa3f05cc6fd39a372","chant/guanyin-pumen.json":"3b801e49d5f0aec116eb1dfe3a08339aca1f8623","chant/heart-sutra.json":"ae0c329f7fe7e87c37e80117be620c9a5e6be04b","chant/manifest.json":"c3363a336609738a2abb6892bd5f6254b97fa9f9","chant/rites.json":"58c33ddea0f1fe1c2cebe0cae5e0970cab2c93b0","chant/services.json":"a69186255aa16278f3a8ab6e9256186c546851dd","chant/texts/dizang-jing.json":"9aa28408a75c808b8c2f1f81ef8c285378bdd0fc","chant/texts/sanshi-xinian.json":"696cb542f10427b88657a7cf0bd4cfdbdd8a63a8","chant/wangsheng-zhou.json":"3ab2ec8ab2eabf6427381e69c1b3b22616c0ac25","fonts/fonts.json":"71099eb532cf7568d245d5a30ae528ead65e3b9b","index.json":"9d104b914ed67af8a66cca9d7d6727be31917bf6","notes/afanggong-fu.json":"da21717d0506622310416e0b6d05a9a26c72cecd","notes/ailian-shuo.json":"7c916e4fbf99d010169e20f651f99da7b67f0674","notes/amitabha-sutra.json":"0ebe60a9ee3154514c05a92e6dc7e788cbb18185","notes/bai/afanggong-fu.json":"fd1400829fbfe4d856b3adc299cc42753e01fb1d","notes/bai/ailian-shuo.json":"4e4ea8ca7140b4ac00e01706824fc9f28027b804","notes/bai/amitabha-sutra.json":"85ad199993995f11a2bb4c329039f0433e2ca24b","notes/bai/caigentan.json":"f167d6eed6fceb67ab3a810f97c4127dd0b7619c","notes/bai/caoe-bei.json":"5a20ff6186ae54eced8cf922685b63ba71dacc03","notes/bai/caoguilunzhan.json":"099fa9c8d7858a37b251789ff5f1aa9033986ae7","notes/bai/caoquan-bei.json":"9ac99949c33f013a5167ecf03f71cf189fa9410d","notes/bai/chenqingbiao.json":"ab45e20a8ff4b741838b3d20665149c8394f7d5e","notes/bai/chuci.json":"041be007a745979b5c0acc381b08421b1f0509cd","notes/bai/chunye-yan.json":"257ec42b1db65649c4b9a10075281f7bfb544f32","notes/bai/chushibiao.json":"34f7ccd2d9d8c5bec4dea04c5c4f1c6c58103c34","notes/bai/dabei-zhou.json":"54cbbce563af66e4f1dab22d708abab45f081fa5","notes/bai/daodejing.json":"d6a465736ab348bbe9361139eb37bacc7d308b6c","notes/bai/daxue.json":"700c4fcd4d7a0165fa3a00f6dcabe340dd61034d","notes/bai/diamond-sutra.json":"cdd03b5ad1efb6878a3b7ac586b50bf1e76d4dc4","notes/bai/diaoguzhanchangwen.json":"b358cc243ce54deb3f450de8a606d171ac03f72f","notes/bai/dixiezhongshushu.json":"0d730b8605bbef3e06a6250aedadd0109030f24a","notes/bai/dizigui.json":"450aa38e479189165690fd65ec4af4fd582c86bd","notes/bai/dongfangshuo-huazan.json":"9e5eb1e85d1a645dad21bda00c7236850c22400b","notes/bai/guanyin-pumen.json":"c9c9feacdec1f90ac1fa5a00e3a58d6491723034","notes/bai/guiqulai-xi.json":"5393421c37a69124c5ff27f9ed22ffc47aa45ebf","notes/bai/gushi-shijiu.json":"833fb9f1dffb0f1cb81d5346a12d0acbcc33f471","notes/bai/hanshi-tie.json":"96cc541d6e58953dd1372eee34fd69cc844377a0","notes/bai/hanwei-yuefu.json":"dcf0bd10fa9ac291df0184abf0daf2b34da196ec","notes/bai/heart-sutra.json":"7da1c3ff6b4f56407bbb6cb8dd2cf6b1e7159d98","notes/bai/hou-chibifu.json":"af02f9a1586cc8dead03e8d0a374575b362ec895","notes/bai/houchushibiao.json":"ee3a99330e9b524afa0ac9eb4607aef3f00bbb5f","notes/bai/huanggangzhulouji.json":"9be1f1fe874fdd4ee2d97ebdbcc8dd18a94bb116","notes/bai/jinxuejie.json":"8d90f2b3fd6873f4da383c9d39cd0e876e6db153","notes/bai/jishierlangwen.json":"514ea2a0b178524a60da9d9380b23dd91b98c440","notes/bai/jiuchenggong.json":"520144941d9b622785dcba1ae7c8ea8d59830c35","notes/bai/jizhi-wengao.json":"5bb455445a1957c8e74446486bf5162d54c225ad","notes/bai/lantingji-xu.json":"4334ce92daa8ae7a846672287ed8302e3e25ba87","notes/bai/leyi-lun.json":"7396c74aef15180aa1d667e69126ef16d34baf65","notes/bai/lingguanzhuanxu.json":"e2f626fd0302465feae2666901a91358775918be","notes/bai/liuguolun.json":"68d4135af9cf75b24f90a8fc6bd0b0f792a08a0f","notes/bai/loushi-ming.json":"40812dd1e48704f0cc1444d9a8bd1952db63b0d7","notes/bai/lunyu.json":"11f225894f505b26959792f3c814aee735b823a2","notes/bai/luoshen-fu.json":"3cd1d246d9c7f0a81c69218866a55bed89e72bb8","notes/bai/mashuo.json":"2e6f80282acf035b288e62beabb7168af62c4343","notes/bai/pianpang-bushou.json":"4fd1d5fe144dd2109e2d33a648e2508b5afc0c7d","notes/bai/qian-chibifu.json":"007382619a8186745280cd73ec79257a3c344d49","notes/bai/qianjiashi.json":"0d62c0cb2b357d868424d00304e32f8c8cc1b3b1","notes/bai/qianziwen.json":"748de35504a7c9091e555348239f73202866b7d0","notes/bai/qingjing-jing.json":"6674a6a02875a82844214fdbb9980b8c4b06c326","notes/bai/qiushengfu.json":"4ad4430c06b2f2bedb66fed71cc54e060818dbdc","notes/bai/qiuxingfu.json":"8231d05c494b4a5fad4b1e7e7a68299a2c21ed3b","notes/bai/quanxue.json":"9e6d63d52a74cd1c4942c772b9f5ffdc36b9fb0f","notes/bai/sanzijing.json":"3077b22eb0124d8e7d2a1f4cdd208299b7b04611","notes/bai/shangshumiyuan.json":"d4cd807e45200f5108e641a80a8f209a420907f6","notes/bai/shengjiaoxu.json":"66e0ff20755c402554a3c40fb84104620b369bcc","notes/bai/shesheshe.json":"5f508485d8590a1031ce9395ab9be038b1cf307b","notes/bai/shijing.json":"9fb80f6048bbe98b15a221beb244a6b310e8a4cb","notes/bai/shishuo.json":"71d53482bcd92a04998ee08eb29c7bf133032a14","notes/bai/shizhongshanji.json":"3bb6134c2423ef3e79244f4e5c205d7de78aff0b","notes/bai/shupu.json":"86e51d5b6a0241186eca094b87a64495d20f6981","notes/bai/shusu-tie.json":"753d628b9eaa1efe95ec688e40a626de0b48f5c5","notes/bai/songci.json":"6e24f877c4da2856befdb314f146f19743088d21","notes/bai/songdongyangmasheng.json":"0b23f6ccdca1bf251b58b30e649e6b2ee59890af","notes/bai/songliyuanguipangu.json":"94aa3030ace7dfa8054b4ff4fd36a3923dc68ee1","notes/bai/tangshi.json":"b19dad56a69b0e6e7c28c3e099b7eacc2346857e","notes/bai/tangsong-buyi.json":"34c478c4c0605a8a021b765fc2f8daffadbf1d92","notes/bai/taohuayuan-ji.json":"4393d9195cb02d865a4c69034481941a0a16f061","notes/bai/tengwangge-xu.json":"12d5038a67f5bc46350692680a98f56dda33f452","notes/bai/wangsheng-zhou.json":"d873405918b842c8413fa1f0d173a4e6b4b1d9d6","notes/bai/wuliuxiansheng.json":"c4d7f79bab888ecc62aed032dc7ffe060f5f4d8d","notes/bai/xiangjixuanzhi.json":"9eba7b28e60740f16eba3564aeeb2d77a7e305cc","notes/bai/xiaojing.json":"794666074147842d4db5262df699b79c2c8eeefe","notes/bai/xiaoshitanji.json":"731c1ea6bf4c55aff168c14f7d69a09bbf33d6ed","notes/bai/xiaoyaoyou.json":"da3c1ea5f5b13f3ee535209b250fe14def1c856d","notes/bai/xuanmita.json":"f4b1749f613c15dfbdff2d6aabaf20509079bad7","notes/bai/yongzi-bafa.json":"10f621ac5a66a00d3bfac9c05ef8235446da7b27","notes/bai/yuanhui.json":"b06f9297e5b171c298cc449278433d481517acfc","notes/bai/yuanqu-xiaoling.json":"c32d1659ec23eb58955ceae18b31db326a254c87","notes/bai/yueyanglou-ji.json":"09bc245abc1c1f3f40b2bfb03027b2c496528db1","notes/bai/yugongyishan.json":"b415d756e22438770806cddc3dd6938abfcec7c8","notes/bai/yuzhuyuansishu.json":"0e03eaec5aa6d92411742a89580e75f63c19a93c","notes/bai/zengguang-xianwen.json":"1ae73ed4fb2ab82dd8a063a67893396e0ab34c46","notes/bai/zhongyong.json":"07b274c3c9bd51b2538b6728fe77da1c228aecf4","notes/bai/zhuzi-jiaxun.json":"6e2ce046956ab2d8a4bda85d465a401f057b88ab","notes/bai/zoujifengqiwang.json":"1e48656312dcce513b343f27ff4878c7178b224d","notes/bai/zuiweng-ting-ji.json":"7f25c5b9bba81d39f12174dc4d12602f1c4cb9f1","notes/caigentan.json":"7bdc34a779f0c8cf28f8a0813746e1dd098e63ed","notes/caoe-bei.json":"3d32269e3dab5a583626b2dba23c794a8c8c1906","notes/caoguilunzhan.json":"c2a79b3c85d4c390258288ebd285053856b8da07","notes/caoquan-bei.json":"e895268c85f24285db317f7b229f3e24ba32a59d","notes/chenqingbiao.json":"c4828ee400bdd7621a17d6282ddf002f6f21e16a","notes/chuci.json":"627966184ddc6073cd45d81fd0e583cca211dfce","notes/chunye-yan.json":"f6db32db8e18bdeb08c5f85813dc76331b193ed0","notes/chushibiao.json":"ce91f87bbfe0cd4c9e5c8803cdd46db4db6083e2","notes/dabei-zhou.json":"306d29d9ee3e7d502932630bac0dea5637c8bbe5","notes/daodejing.json":"83e3ac440a26157e5e0bcc594edbf227dfe7802d","notes/daxue.json":"d1bad2e5400d9bb34ae14cd7ac666352d76689bc","notes/diamond-sutra.json":"3ab2bcb81d6b6045e2bf3a7a5a1d9adf76236812","notes/diaoguzhanchangwen.json":"d9f60edc401e5037604bd6228576277acfd4e638","notes/dixiezhongshushu.json":"246017ad75927defc5106f47ef0c2fe5ebb8c67a","notes/dizigui.json":"57e078ee359774672dce5d4550b92fef3d4c7ea0","notes/dongfangshuo-huazan.json":"4637bb4c9405976c6fd901dd68598e53bee7842b","notes/en/afanggong-fu.json":"2580a5d4a77409d4dfba54c037c60a26abeca290","notes/en/ailian-shuo.json":"74a3144b11e38f0c2fd97f76e87dae8844299460","notes/en/amitabha-sutra.json":"0b151751f74358ee90525af9bfc1cbfc813ecfc6","notes/en/caigentan.json":"601119d28140e8de748d95abe22fa57798e0c052","notes/en/caoe-bei.json":"1c7d8002befaeac05a14a2a51056ca9578718c50","notes/en/caoguilunzhan.json":"33b2e8a9462a71ea604565017e77c654aa575513","notes/en/caoquan-bei.json":"1c4c76495ddc3d36e4e28c62fdf753d3063ba0ec","notes/en/chenqingbiao.json":"fd36ce45f1484b4ed7bd31ccd5118d58eb417a2c","notes/en/chuci.json":"ef5cdc1f30d5355c9a3656c8dacc5f7c59dd7acd","notes/en/chunye-yan.json":"9cfa1cf4c824ea63db50a2440198f339a4003294","notes/en/chushibiao.json":"432de517d96e74a63fe30f242c426aaf40b4665e","notes/en/dabei-zhou.json":"52008d10d4819ba441f60921317ae561f02dc9e0","notes/en/daodejing.json":"8ec3eb7bf73240280104d6dfcfd262e6c2231ec1","notes/en/daxue.json":"a76e029151f33270da45d86af282ce6f4d922412","notes/en/diamond-sutra.json":"325756baf0483f9c8517cc939153de71526e8472","notes/en/diaoguzhanchangwen.json":"e8d22b0c936ee757eb4e108ca98bc681923455e2","notes/en/dixiezhongshushu.json":"754436c627899127dac9031f89e8f0272e13fe18","notes/en/dizigui.json":"a396a39aa1e879f73c7b484dc3fa7daa6f861142","notes/en/dongfangshuo-huazan.json":"21a0caa00d41a49ad25fefbfdcca0902551fba86","notes/en/guanyin-pumen.json":"9259b4995c6719efea528697612723a28e531dd4","notes/en/guiqulai-xi.json":"7578417a9fd67eff865a43dbdef6d8b8c4f41a39","notes/en/gushi-shijiu.json":"a30c37d5819bf1fb79a8566ae51a7713288c1d05","notes/en/hanshi-tie.json":"269981e5a9ec3c4cbb1604b68574925435ae8ffd","notes/en/hanwei-yuefu.json":"36485a2caa90faeb90ed0574a94d42a9a410aba5","notes/en/heart-sutra.json":"9d73aebb99985eccf7bdade86e9e53cf1ba5f9f1","notes/en/hou-chibifu.json":"c12c20b46e046f0066bb78d179111cba169bf1c1","notes/en/houchushibiao.json":"fe932641b9d2a43e3aeb0655335ce75693c2f210","notes/en/huanggangzhulouji.json":"9ee8611dc961f638f0ea632c88dc0fd6559d848b","notes/en/jinxuejie.json":"cf962bba58c08e73d708709a0ac453efcbb1eaaf","notes/en/jishierlangwen.json":"5fc65c362b15f4a936a7b360bb2cc49823cfa014","notes/en/jiuchenggong.json":"2d56fa28932ec3904890deb94188efbe21586cc1","notes/en/jizhi-wengao.json":"91b3def3a775db91c4190cbc13b70e67b9a5e5f8","notes/en/lantingji-xu.json":"211b51c28699aac37ba4fa4cc8bbf7b2fc89dca8","notes/en/leyi-lun.json":"6c56765510bc896334a06a6677c6f0ced19f2380","notes/en/lingguanzhuanxu.json":"c995a2b4b55cb6efb85e72a56b8723bb1e43e4d6","notes/en/liuguolun.json":"2945f1e8c76cdb3bff90750ad74a464d8784ec42","notes/en/loushi-ming.json":"8147f6d36ab1249ca454c4cac8f7b62b2b194cf8","notes/en/lunyu.json":"ba5b07de4234a46037b87c6d22622a5d288d3ccb","notes/en/luoshen-fu.json":"dd145d8fd1cbb4907bf599c632e15c2180c051a0","notes/en/mashuo.json":"2d2316193dfdd4e196d9e6623a53fe11148db1be","notes/en/pianpang-bushou.json":"17cf73bf2a18fea7f403941d86bbb9cdee262a7f","notes/en/qian-chibifu.json":"1454c9b88fbf867b4f79ad3025c5f13215b78f80","notes/en/qianjiashi.json":"b12caf95ee50b6d6078075d7416a9bf5e31aac77","notes/en/qianziwen.json":"61058a9490a4b8fab6d42e2b4f626345a3357a5a","notes/en/qingjing-jing.json":"a99c5ae0f1debca44e81017591a786c00b65a29f","notes/en/qiushengfu.json":"93e399d9de3cc36612eb045964bfb186d58bbe4f","notes/en/qiuxingfu.json":"1531f3b47402e22bf2bb131834c2b29dc376a018","notes/en/quanxue.json":"2c7a8bf4973f98c87e375ad2ddfe268e0243d0e3","notes/en/sanzijing.json":"d8f845c29e781766e2542aaa327bea5db11ced7e","notes/en/shangshumiyuan.json":"925fdef90a0337e0ac37977d9ec44dc46b481243","notes/en/shengjiaoxu.json":"1fda29ce88a1904474f7a5a89e85408772e98f5b","notes/en/shesheshe.json":"d4c713fa46b42d8420f633053b60fb1f44e15eae","notes/en/shijing.json":"071d80fae9a78cbdffecce626b55bbb4919f416a","notes/en/shishuo.json":"00750ec20cd8a9af2d9e9db2ae74c89e55fd7eba","notes/en/shizhongshanji.json":"8dd037fed71182acc41497e9f57be38135a5049c","notes/en/shupu.json":"bd00a48cecbab46ec83073d6e35e666a7ffd1515","notes/en/shusu-tie.json":"6e51c6bf220efc4dd871b9aa9c789897567fd887","notes/en/songci.json":"a5f46b051df0859569d9ff98a8a4d5b8c5935028","notes/en/songdongyangmasheng.json":"221fa7f911bbfd63feff8533580acca9cac972f1","notes/en/songliyuanguipangu.json":"d9c45d54574dee17bb3b493a33a25bb77645186b","notes/en/tangshi.json":"6124de64119b02474a8feff6a6d6ececa06ae54e","notes/en/tangsong-buyi.json":"247fe40fbd6c1faac6583f5a7f4a65ad411e62bb","notes/en/taohuayuan-ji.json":"f4734d5ac849b7c3de72c967e8bb52271ddc959e","notes/en/tengwangge-xu.json":"68f58154e406b39dc106008aaaa14ad16a9ebaf6","notes/en/wangsheng-zhou.json":"bc77aead0ed1549ac0a7806297ef53452fa877c2","notes/en/wuliuxiansheng.json":"6e784dbcfb3c906412781d8aa75f670c17bd6db2","notes/en/xiangjixuanzhi.json":"26e162309cf89b74d16cc8611716b90a33433610","notes/en/xiaojing.json":"341e575d3fadf492c2515e252f52b052cb867e31","notes/en/xiaoshitanji.json":"b025ef3c780e5920918883aaf2598b30ee8f75ea","notes/en/xiaoyaoyou.json":"f572c6a872dd6ef3bcd411a2c6c8966b90f6d9b2","notes/en/xuanmita.json":"33a91874d2be53744f227302fefc8c6586f4ebb1","notes/en/yongzi-bafa.json":"4f27b85d9c26efb5fd130f4af0a120335daadf54","notes/en/yuanhui.json":"fde5b53bc8382ecfb9a8f1dffd07766101101bd9","notes/en/yuanqu-xiaoling.json":"a707547d6f2b3dc4e401c03ddcb7179bb580aedb","notes/en/yueyanglou-ji.json":"fd956edd7d2ce242df864b15ff023d178a60d2e7","notes/en/yugongyishan.json":"28475e11734f7dfeafb9c9bdcc035369caf44fbf","notes/en/yuzhuyuansishu.json":"a28f701686ee72f98072086a43a2cd81ee7ed90a","notes/en/zengguang-xianwen.json":"6faaa9ddfaaf32487b2c6d1e350c4f662de009d8","notes/en/zhongyong.json":"6cbeeb0542c30dfe4d916659cd0bdde4c06337cb","notes/en/zhuzi-jiaxun.json":"dcaa811269504dc4250f036526f5a93470ca9bab","notes/en/zoujifengqiwang.json":"eafcb8fb3157432e5a499712f275b1dab6f54dc2","notes/en/zuiweng-ting-ji.json":"770f00171381233c645609438775214f18443376","notes/guanyin-pumen.json":"756726cec1fd84f8ffff685006247b3c468057d2","notes/guiqulai-xi.json":"c08d6f79ab23e2e848d0d4b0f1f71dd2f1a8e2b4","notes/gushi-shijiu.json":"37ffc232969e8daea25dbf2d50687f0429e03f6b","notes/hanshi-tie.json":"f477680c6c1858558bb13b4d6a2156722d8175aa","notes/hanwei-yuefu.json":"e14b123897621cfadcd3c3c6120ee17fa6933825","notes/heart-sutra.json":"76a0274ee695ef79c950ac64475cbf5952be1fda","notes/hou-chibifu.json":"37f9ba5a42e9f96cbccf1ff42448165e199224c4","notes/houchushibiao.json":"cd1cd28c279d203d72fbe0ad81e9c8986666f38e","notes/huanggangzhulouji.json":"2ea8efca3043ba71490cc564af9a0e8733e76841","notes/jinxuejie.json":"22c496e8dd72162501207ab2f07ef39e0f304274","notes/jishierlangwen.json":"cbde994e1ea8880473a9aad29427ec22f0f0ac04","notes/jiuchenggong.json":"e9a67c08e0dca70ca66b2c029e159512d3a27d0d","notes/jizhi-wengao.json":"97dda0f58db658e2bd2f06a133c7825881300595","notes/lantingji-xu.json":"3721c8694044c74f71dc4935023ec734647d8516","notes/leyi-lun.json":"19484ec695a807c6c6de180291539b5976ef7462","notes/lingguanzhuanxu.json":"66d9526595d365ec96cc57e150f1ce5fc8f195c6","notes/liuguolun.json":"dc29a580f674e33a052876d6e19dc91eccf1aaca","notes/loushi-ming.json":"6122c75ec2bbc0b0fcbe1c47e4a63a217b11b610","notes/lunyu.json":"cd97b20ab2554625bf9f0a25c8cc7c46749a9a90","notes/luoshen-fu.json":"ed37270b3f10f7b273ad492bd520045c396b7e36","notes/manifest.json":"33f6090f919ea332d44daea21246b7c1b3a0fe3b","notes/mashuo.json":"b1b7817ce03eae8e54ee971580831ce74bd32184","notes/pianpang-bushou.json":"7babacf198a6a7c85bf3fc27b53738a0f9d9a238","notes/qian-chibifu.json":"050e180d14d420bd1bacc8dc9afa39a70ccd5d3c","notes/qianjiashi.json":"a6fc9fb380e57e3c62d9c6b9207c9c4233752171","notes/qianziwen.json":"0f8ca4178b5a8ee0f84502831a61f6928b8f7e17","notes/qingjing-jing.json":"3c28c48517e6ae12aec3060c4d8b4c69a5be94a3","notes/qiushengfu.json":"6453e371a59d65af2cd0617485518d2cb5c49f8e","notes/qiuxingfu.json":"a11e03583dafe98c0124e756a9c021845247031c","notes/quanxue.json":"d6546dd62e5551e8818a40b5b50a35e6a72ddff3","notes/sanzijing.json":"5786b05765577f1e67da25c324637afa0136a724","notes/shangshumiyuan.json":"9249ac7747b30b5493c6a5f7ae748fd2d8a69ce6","notes/shengjiaoxu.json":"82b723e55b84db440df10747db4d6a643df993e9","notes/shesheshe.json":"3c0faef06f77641239c91753674010070fb1b264","notes/shijing.json":"a4839ede8600a04c5b8d2c00e463b2c8fd95f7b6","notes/shishuo.json":"43beec8ea53ac991926701a1c8731b4f26ef826d","notes/shizhongshanji.json":"d8ba918c41acf0b785f7ac0abd1f5e01fa5c3b1d","notes/shupu.json":"776a9a65496898335870a2cc770e921bb95b81df","notes/shusu-tie.json":"157690e6bd757f7eaccd02da7de3285d794a777d","notes/songci.json":"579db74d8988bc67204ef1b8d0d46b03a4a32192","notes/songdongyangmasheng.json":"96828103dcc62318fecfe042f9f20186dc3a42c0","notes/songliyuanguipangu.json":"922c4b3d7e2a8e547900b3357276f3868bc973b2","notes/tangshi.json":"1513bf12dc59f43bab26b9d5c2f0b17918573f3c","notes/tangsong-buyi.json":"fa31ceb629e2c40f55a4b3c3abe0b57b4daa8440","notes/taohuayuan-ji.json":"1c57dd5d1c0accb7ac81fc29c40b9d1f2d58f328","notes/tengwangge-xu.json":"f03e3026eb8d83edc97c3180044851d0d7cd2cca","notes/wangsheng-zhou.json":"395a8c1cf34f5864f18be7f2fe3f586d6f79c491","notes/wuliuxiansheng.json":"b9de642d62baca614097386978c195a20410e91f","notes/xiangjixuanzhi.json":"a6702f3880fa20e134dc1fa371e58f7113ba10a1","notes/xiaojing.json":"03237c9230b07e01f37be7ca550de8f91581e4ea","notes/xiaoshitanji.json":"3a1c8b6d481fd0bf57079fcf245deaa4a1f845e0","notes/xiaoyaoyou.json":"418a3bf2966b9397ad850c22795e4fb3c28ca669","notes/xuanmita.json":"f3879f731e05116e2563947875a8736974fbe5ff","notes/yongzi-bafa.json":"94ef3b296b04354aa54875b0172cba512dc94f9c","notes/yuanhui.json":"11e964c932aa9a492e14fa742c390d7825fd4aa3","notes/yuanqu-xiaoling.json":"527c39f5411368c532b6a175e78d7d3b46e0fb49","notes/yueyanglou-ji.json":"d2d2a1f4bab1d4b02c88515587e45cad3d08c5f5","notes/yugongyishan.json":"3aea5df0763dbb0b8db7690966174afc5f88e53a","notes/yuzhuyuansishu.json":"67e72af54404aaa9eb7e8a194514a25dbb0456a3","notes/zengguang-xianwen.json":"5353f68f6ea3e857e3c92b32bdad0c83916117a6","notes/zhongyong.json":"28d95aaaadbf4cfad6d2a4ad622bdf81ae58e7bc","notes/zhuzi-jiaxun.json":"9db6a797daf20dd7b1cbff6e10f6cabb51cb0484","notes/zoujifengqiwang.json":"fea29ee8fb225c5f1f782a8ba7ea8570fa1db53a","notes/zuiweng-ting-ji.json":"c8922ab9ea1bae057a9102ba3c9b6e8b632b24b8","strokes/manifest.json":"2e6532a7060ecbe2c922d124b6b5e2913b691f15","texts/afanggong-fu.json":"551cab3c798683fb777d1d5448d566cb5b928226","texts/ailian-shuo.json":"bc06379a048196fff12e464b0ac7a3ebda3c204e","texts/amitabha-sutra.json":"f596de44535f7948dc9eb24950bec73db7b1f417","texts/bihua-lizi.json":"5daddc40bf44e8c0ae9d47122a3904ab94050127","texts/caigentan.json":"d73b3071f941da8cfaa0f0953e49864c8aed2bc1","texts/caoe-bei.json":"acdb9a1c9e33540c24969c277180f966229375b1","texts/caoguilunzhan.json":"73429b7e9916ce38dec44df70e7754e82c77d77d","texts/caoquan-bei.json":"e57db842712f982179e458f4f2da63d652702146","texts/changyong-zi.json":"7c645360baea2791695bd550fe318c532d0ec452","texts/chenqingbiao.json":"ba395a3ef351f03b853eb5672710023086257985","texts/chuci.json":"ba2bed14cfc1307e06acf2a48e7154d9d884dd7d","texts/chunye-yan.json":"4b386f9a841ea9f9e48d879583ab2e8d2a17ecb8","texts/chushibiao.json":"eccf3ad7dce2017f296a1abcfaf3515d7ac28fe2","texts/dabei-zhou.json":"e9652e88806ab22abc2f98ff3012f1a1639eff02","texts/daodejing.json":"8bbf42765ea37539b51a765e08afdb7b375bb7af","texts/daxue.json":"40b8b5ff1182c4cbf3e781de1db011f70b87cef3","texts/diamond-sutra.json":"9066130beb4dde79f04338cce05ca8394022969e","texts/diaoguzhanchangwen.json":"81d3666a96c39406ff1332f4a1015a65a39baf16","texts/dixiezhongshushu.json":"22bb6c04ab7389f90957e0d211302068397acf7e","texts/dizigui.json":"d34b98c543f05275b68ce99e3781d77372cdcfe1","texts/dongfangshuo-huazan.json":"abec7583aa59806657582daefe7e4ac46517b977","texts/guanyin-pumen.json":"5dd3bc239d96a108da4a92560c01abaab1fb802d","texts/guiqulai-xi.json":"a56d20892b9ce8ec0d1ebbb7b09a50d8347769eb","texts/gushi-shijiu.json":"f67edaea8e9a7ec13672e9be8c9f269e2cb95705","texts/hanshi-tie.json":"41ffffca38eee98cd0850d0b22ad69502e3162d7","texts/hanwei-yuefu.json":"9a654eb94d8c4324000799b740f6dd6b4cf81d47","texts/heart-sutra.json":"7cb5fff05b893ecc47d00bd59b7e8ab2708bb77c","texts/hou-chibifu.json":"6a1832403c402458463669e739dfb88007a903a6","texts/houchushibiao.json":"a098fb59269c01638d933bc993ddfb77090215c8","texts/huanggangzhulouji.json":"3dc421b6c3fa5c458e058d690e708c12b7ce72ec","texts/jichu-cihui.json":"c9e447a50561f09cd733c49eb13fc45fefc0cfdb","texts/jinxuejie.json":"961ad73dbfa5a7e45e37836b500ee22efe5c9a57","texts/jishierlangwen.json":"76fbe045b056fcb5b6e880790d3521e98c3a548b","texts/jiuchenggong.json":"aa23b5fc544231bb4fa327a7c1815716faf87596","texts/jizhi-wengao.json":"b6ff3affddda603690504bf0b24cffbbb4f1a8cf","texts/lantingji-xu.json":"652b38a162f384731b557f5c441d462f356c5df7","texts/leyi-lun.json":"372d8616e0d5289a0958d098e5fe1d78823b3eab","texts/lingguanzhuanxu.json":"510d434e04838c510aa838263e55e37184d87616","texts/liuguolun.json":"494158a3e515e16cc138463abcbdddd3a450cad6","texts/loushi-ming.json":"810dd47fdbf9a650799962ffcbf0a3a1df5a2892","texts/lunyu.json":"e088a27d10e750f8c39e86bcb85241ef5a58fe2b","texts/luoshen-fu.json":"30e8d8343019d1dcf54f24858255803d6659a37e","texts/mashuo.json":"ee28e3540d931c3da23537e3e4dfbd7397aeed2a","texts/pianpang-bushou.json":"cae6aaf84820c8d5a073014b2492fb222c2d66cc","texts/qian-chibifu.json":"6265047967f482144f875278225b37b9b27fa013","texts/qianjiashi.json":"bc7a2c520bb6e32ccabad8085eac24ec897ac848","texts/qianziwen.json":"1931b24f41ee030bd042f48986c4036102f396cf","texts/qingjing-jing.json":"51f9ad426153f0f2580bb47881ce222abdecbf00","texts/qiushengfu.json":"51b884cf989e28b0378e6a264bb9e4ff69d6c5e1","texts/qiuxingfu.json":"952a490930d5f1b096ddb275840e3142232e7d47","texts/quanxue.json":"7bc61066f45ae6cc556a71dfbd36c1ae77fc52a5","texts/sanzijing.json":"ccbbd287c57172cfd70b5794074063849e35571e","texts/shangshumiyuan.json":"7d06f4c78cc5ecd26f415900f3fe9769e82f325a","texts/shengjiaoxu.json":"28188161256f35c9d52017f013c10a060a0732f0","texts/shesheshe.json":"f5aad3e317e12f223e7f6f1bee38d1737cf5c46a","texts/shijing.json":"e26f3c0ef59123d004b6d122738cb7c657c6e03d","texts/shishuo.json":"fa8190aaa939e275c1f40568e8b33ac27243d837","texts/shizhongshanji.json":"171a957db9914120cf11333b1ba9965f9422c58d","texts/shupu.json":"5815144561a4ead6dc9d95f863e5e137bab53b6f","texts/shusu-tie.json":"0404e6a814ccad5236bd333757683fe5bf0bba0f","texts/songci.json":"e257166036ce4af81581bbed4df0817eb579a755","texts/songdongyangmasheng.json":"68fbafd3568449742684fcc72ad7af56e216da16","texts/songliyuanguipangu.json":"b528c9b9ad407c82e994b5e6bb4e991db9071bcd","texts/tangshi.json":"8f98cff29902689bee5900bf96f5f825dcb64e56","texts/tangsong-buyi.json":"6e1bf97e4ce8c2f1b14d45bf866555cb9af478d8","texts/taohuayuan-ji.json":"5e4036966487f88dc4a838923c736d7afae37360","texts/tengwangge-xu.json":"83acfec688444340eba0667d8001a0a8556a5c9a","texts/wangsheng-zhou.json":"f940cd1ff0085f9866e0d6ad00221212fcb1ce1a","texts/wuliuxiansheng.json":"6755fdd8d012eecdd83795aee97efdaf9f1eefe1","texts/xiangjixuanzhi.json":"9ebdfd6dd101ece09321a7df911d6febf51905b0","texts/xiaojing.json":"c71aa2d4c23d9d24b765aabbc61d4a227dd5697f","texts/xiaoshitanji.json":"f49d3c9fa8a400020207ab8bdf3842a0b1f3535d","texts/xiaoyaoyou.json":"80714ea5a40b341a02b0533344ca3c4a6097dadf","texts/xuanmita.json":"cbb52919286f2634b91a369ce2b0657f432bc4c7","texts/yongzi-bafa.json":"9de0cb9581cdf4a66e722ca38795a7cd97bbef88","texts/yuanhui.json":"d0aa981eec451a891497da1a32fa14fb3fb37177","texts/yuanqu-xiaoling.json":"91f230e7a6bcf9666775ebffe98736b4f38a6a53","texts/yueyanglou-ji.json":"ebc1d456ef9c31372e7336cf46555758b84c77d8","texts/yugongyishan.json":"8bbe23a1cab5f155b5e2ee9de857b316d080f0a3","texts/yuzhuyuansishu.json":"1a964edf298a91f846fd2d5b9e6a86ba5a65213c","texts/zengguang-xianwen.json":"fc37ed8bd68eee486a9cda897c981d1b788ed269","texts/zhongyong.json":"306d57b67b6274169bffb7a0852742a9a9f6223f","texts/zhuzi-jiaxun.json":"92b50a7e6691bf798bdb63b8c4e695510decbdf0","texts/zoujifengqiwang.json":"02ff293d1ccd88ccc29bc55e53fb3aa941a826d3","texts/zuiweng-ting-ji.json":"10574679ab42705d7743d6003deb03e744abb412"};          // path under library/ -> sha1 of the library files in CORE and MORE
var SCOPE = self.registration.scope;
var CHANT = CORE.filter(function (f) { return f.indexOf('library/chant/') === 0; });
var SKIP = ['download/', 'apk-www/', 'android/', '.github/'].map(function (p) { return new URL(p, SCOPE).pathname; });
var LIB = new URL('library/', SCOPE).pathname;
var FONT_DIR = LIB + 'fonts/';

function skipped(url) {
  if (url.origin !== self.location.origin) return true;
  for (var i = 0; i < SKIP.length; i++) if (url.pathname.indexOf(SKIP[i]) === 0) return true;
  if (/\.apk$/i.test(url.pathname)) return true;
  return false;
}
function isFontChunk(url) { return url.pathname.indexOf(FONT_DIR) === 0 && /\.woff2$/.test(url.pathname); }
function isLibraryData(url) {
  return url.pathname === LIB + 'index.json' || url.pathname.indexOf(LIB + 'texts/') === 0 || url.pathname.indexOf(LIB + 'notes/') === 0 || url.pathname.indexOf(LIB + 'strokes/') === 0 || url.pathname.indexOf(LIB + 'chant/') === 0 || url.pathname === FONT_DIR + 'fonts.json';
}

function abs(f) { return new URL(f, SCOPE).href; }
function oldCaches() {
  return caches.keys().then(function (ks) { return ks.filter(function (k) { return k.indexOf('moxie-') === 0 && k !== CACHE && k !== DATA; }); });
}
var FONT_CSS = 'library/fonts/fonts.css';
function cachedCss(name) {
  return caches.open(name).then(function (c) { return c.match(abs(FONT_CSS), { ignoreSearch: true }); });
}
// a fonts.css response -> {file URL: {family, ranges}}
function faces(response) {
  return response.then(function (res) { return res && res.ok ? res.text() : ''; }).then(function (css) {
      var out = {}, re = /font-family:"([^"]+)";src:url\(([^)]+)\)[^;]*;(?:unicode-range:([^;}]+);)?/g, m;
      while ((m = re.exec(css))) {
        out[abs('library/fonts/' + m[2])] = { family: m[1], ranges: (m[3] || 'U+0-10FFFF').split(',').map(function (r) {
          var p = r.slice(2).split('-');
          return [parseInt(p[0], 16), parseInt(p[p.length - 1], 16)];
        }) };
      }
      return out;
    });
}
function overlap(a, b) {
  return a.ranges.some(function (x) { return b.ranges.some(function (y) { return x[0] <= y[1] && y[0] <= x[1]; }); });
}
// The cached font chunks this release no longer ships, each with the files its characters now come from (need; null = unknown, keep it).
// Published chunks are not renamed, so this is normally empty; it protects offline readers if they ever are.
function staleChunks(newCss) {
  var keep = FONTS.map(abs);
  return caches.open(DATA).then(function (c) { return c.keys(); }).then(function (reqs) {
    var stale = reqs.filter(function (r) { return isFontChunk(new URL(r.url)) && keep.indexOf(r.url) < 0; });
    if (!stale.length) return [];
    return oldCaches().then(function (ks) {
      return Promise.all(ks.map(function (k) { return faces(cachedCss(k)); }).concat([faces(newCss())]));
    }).then(function (all) {
      var now = all.pop(), before = {};
      all.forEach(function (f) { for (var u in f) before[u] = f[u]; });
      var known = Object.keys(before).length > 0 && Object.keys(now).length > 0;
      return stale.map(function (r) {
        var o = before[r.url];
        if (!known) return { req: r, need: null };
        // (a file the previous release did not name either is older still: nothing refers to it)
        return { req: r, need: o ? Object.keys(now).filter(function (u) { return now[u].family === o.family && overlap(now[u], o); }) : [] };
      });
    });
  });
}
function sha1(res) {
  return res.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-1', b); }).then(function (d) {
    return Array.prototype.map.call(new Uint8Array(d), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  });
}
// Put file f in the cache unless the copy there is current (a content-hashed font chunk, or a library file whose sha1 is this release's).
// Everything fetched bypasses the HTTP cache so a fresh deploy never caches stale files.
function isCurrent(cache, f) {
  return cache.match(abs(f), { ignoreSearch: true }).then(function (hit) {
    if (!hit) return false;
    if (isFontChunk(new URL(abs(f)))) return true;
    var want = f.indexOf('library/') === 0 && HASH[f.slice(8)];
    return want ? sha1(hit).then(function (h) { return h === want; }) : false;
  });
}
function fill(cache, f) {
  return isCurrent(cache, f).then(function (current) {
    return current ? null : cache.add(new Request(f, { cache: 'reload' }));
  });
}
// The 誦經 files depend on each other and on the code, so an update takes all of them or none: the changed ones are fetched into the new
// shell cache (dropped with it on a failure, so the old version's data is not touched) and only then moved into the data cache.
function stageChant() {
  return Promise.all([caches.open(DATA), caches.open(CACHE)]).then(function (c) {
    var failed = null;
    return Promise.all(CHANT.map(function (f) {
      return isCurrent(c[0], f).then(function (current) {
        // a 200 is not enough (a cut-off body, a Wi-Fi sign-in page): the copy must be this release's
        return current ? null : c[1].add(new Request(f, { cache: 'reload' })).then(function () { return isCurrent(c[1], f); }).then(function (ok) {
          if (!ok) throw new Error('wrong copy of ' + f);
          return f;
        });
      }).catch(function (e) { failed = e; return null; });
    })).then(function (staged) {
      // (the shell cache may have been there before and then stays: nothing of this attempt may stay in it)
      if (failed) return Promise.all(CHANT.map(function (f) { return c[1].delete(abs(f)); })).then(function () { throw failed; });
      return Promise.all(staged.filter(Boolean).map(function (f) {
        return c[1].match(abs(f)).then(function (res) { return c[0].put(abs(f), res); }).then(function () { return c[1].delete(abs(f)); });
      }));
    });
  });
}
function fillAll(name, list, strict) {
  return caches.open(name).then(function (c) {
    // one failing file does not block the install (strict: it does, after the others have finished)
    var failed = null;
    return Promise.all(list.map(function (f) { return fill(c, f).catch(function (e) { failed = e; }); }))
      .then(function () { if (strict && failed) throw failed; });
  });
}

self.addEventListener('install', function (e) {
  var update = false;       // an older version's cache is there
  e.waitUntil(oldCaches().then(function (old) {
    update = old.length > 0;
    // The interface fonts and any replacement chunks first. On an update they are required: if one cannot be fetched the old version stays
    // (complete, nothing of it touched) and the browser tries again later. The new shell cache is only created after that.
    return fillAll(DATA, UI, update).then(function () {
      return staleChunks(function () { return fetch(new Request(FONT_CSS, { cache: 'reload' })); });
    }).then(function (stale) {
      var need = [];
      stale.forEach(function (s) { need = need.concat(s.need || []); });
      return fillAll(DATA, need, update);
    });
  }).then(function () {
    // An update takes the whole shell or none of it: on a failure the partly filled new cache is dropped (never one that was there before), the old version stays
    // complete and the browser tries again later.
    return caches.has(CACHE).then(function (had) {
      return fillAll(CACHE, FILES, update).then(function () { return update ? stageChant() : null; }).catch(function (e) {
        return (had ? Promise.resolve() : caches.delete(CACHE)).then(function () { throw e; });
      });
    });
  }).then(function () { return fillAll(DATA, CORE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    // an old chunk goes only when everything that replaces it is cached
    staleChunks(function () { return cachedCss(CACHE); }).then(function (stale) {
      return caches.open(DATA).then(function (c) {
        return Promise.all(stale.map(function (s) {
          if (!s.need) return null;
          return Promise.all(s.need.map(function (u) { return c.match(u); })).then(function (hits) {
            return hits.every(Boolean) ? c.delete(s.req) : null;
          });
        }));
      });
    }).then(oldCaches).then(function (ks) {
      return Promise.all(ks.map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
      .then(function () { precacheMore(); })      // not awaited: activation (and the page's requests) never wait for it
  );
});

var filling = null;
function precacheMore() {
  var net = self.navigator.connection;
  if (filling || (net && net.saveData)) return filling || Promise.resolve();
  filling = caches.open(DATA).then(function (c) {
    var i = 0, all = CHANT.concat(MORE);      // (CHANT: what a first install could not fetch)
    function next() {
      if (i >= all.length) return null;
      return fill(c, all[i++]).catch(function () { return null; }).then(next);
    }
    return Promise.all([next(), next(), next()]);
  }).catch(function () { return null; }).then(function () { filling = null; });
  return filling;
}
self.addEventListener('message', function (e) {
  if (e.data === 'precache-more') e.waitUntil(precacheMore());
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (skipped(url)) return;           // network as usual
  if (isFontChunk(url)) {
    e.respondWith(caches.open(DATA).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok && res.type === 'basic') c.put(req, res.clone());
          return res;
        });
      });
    }));
    return;
  }
  if (isLibraryData(url)) {
    // stale-while-revalidate
    e.respondWith(caches.open(DATA).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok && res.type === 'basic') c.put(req, res.clone());
          return res;
        });
        if (hit) { e.waitUntil(net.catch(function () { return null; })); return hit; }
        return net;
      });
    }));
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok && res.type === 'basic') c.put(req, res.clone());
          return res;
        });
      });
    })
  );
});
