import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Pause,
  Play,
  Presentation,
  QrCode,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';

export interface RoadshowAct {
  id: 'act1' | 'act2' | 'act3' | 'act4';
  timeRange: string;
  title: string;
  script: string;
  actionLabel: string;
}

const ROADSHOW_ACTS: RoadshowAct[] = [
  {
    id: 'act1',
    timeRange: '0:00 – 0:40',
    title: '第一幕 · 痛点破冰与全身照智能拆衣',
    script:
      '展示新账号冷启动如何跳过繁琐填表：上传一张全身 OOTD 或选用路演样片，10 秒拆出多件单品并提取 3D 织物贴图一键批量入柜。',
    actionLabel: '打开全身照智能拆衣',
  },
  {
    id: 'act2',
    timeRange: '0:40 – 1:25',
    title: '第二幕 · 今日理性决策引擎',
    script:
      '演示气温热阻分层、场合匹配与待洗自动避让；展开决策依据，点击单品原地「换一件」验证真实可用性。',
    actionLabel: '切至今日推荐页',
  },
  {
    id: 'act3',
    timeRange: '1:25 – 2:25',
    title: '第三幕 · L1→L2 分层试衣与华裳混搭',
    script:
      '加载华裳「炭灰西装 × 青黛马面裙」方案，先演示 L1 零延迟转体/移光/微织纹放大镜，再触发 L2 影棚高定成片分屏对照与 Gemini 实景精评。',
    actionLabel: '进入华裳试衣与 L2 对比',
  },
  {
    id: 'act4',
    timeRange: '2:25 – 3:00',
    title: '第四幕 · 实穿复利与沉睡衣物唤醒',
    script:
      '落回「穿搭与日历」：展示实穿热力日历、单次穿着成本 CPW，以及超过 45 天未穿单品的一键唤醒闭环。',
    actionLabel: '展示穿搭日历与复利',
  },
];

interface RoadshowCueDrawerProps {
  onRunAct: (actId: RoadshowAct['id']) => void;
  placement?: 'floating' | 'header';
}

export function RoadshowCueDrawer({
  onRunAct,
  placement = 'floating',
}: RoadshowCueDrawerProps) {
  const [open, setOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [activeAct, setActiveAct] = useState<RoadshowAct['id']>('act1');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => Math.min(180, prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!qrOpen || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#18181B', light: '#FAF9F6' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrOpen, shareUrl]);

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleCopyLink = async () => {
    if (!shareUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  return (
    <>
      {/* Discreet Desktop Presenter Launcher (inline in header to prevent overlapping the Fitting Room dock) */}
      <div
        className={
          placement === 'header'
            ? 'hidden md:flex items-center gap-1.5'
            : 'hidden md:flex fixed bottom-4 left-4 z-30 items-center gap-1.5'
        }
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="打开竞赛路演 3 分钟脚本引导"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#DDDAD2] text-[#161618] hover:border-[#18181B] text-xs font-medium transition-colors cursor-pointer"
        >
          <Presentation className="w-3.5 h-3.5 text-[#8A6D3B]" />
          <span>路演</span>
        </button>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          aria-label="手机扫码双端同步体验"
          title="手机扫码体验"
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#FAF9F6] border border-[#DDDAD2] text-[#161618] hover:border-[#18181B] transition-colors cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Collapsible 4-Act Roadshow Presenter Drawer */}
      {open && (
        <aside
          aria-label="竞赛路演 3 分钟提词面板"
          className={
            placement === 'header'
              ? 'fixed top-[62px] right-4 z-40 w-[min(370px,calc(100vw-2rem))] rounded-xl bg-[#FAF9F6] border border-[#D8D4CA] shadow-xl overflow-hidden'
              : 'fixed bottom-32 md:bottom-16 left-4 z-40 w-[min(370px,calc(100vw-2rem))] rounded-xl bg-[#FAF9F6] border border-[#D8D4CA] shadow-xl overflow-hidden'
          }
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E5E3DC] bg-white">
            <div>
              <p className="text-xs font-semibold text-[#161618]">霓裳云枢 · 衣序 3 分钟路演</p>
              <p className="text-[11px] text-[#72706A]">点击任意幕次一键切换大屏场景</p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono-num font-semibold text-[#8A6D3B] px-2 py-0.5 rounded bg-[#F2EFE8]">
                {formatClock(elapsedSec)} / 03:00
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                aria-label={timerRunning ? '暂停路演计时' : '开始路演计时'}
                className="w-7 h-7 rounded-md border border-[#E0DDD5] flex items-center justify-center text-[#161618] hover:bg-black/5 cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSec(0);
                }}
                aria-label="重置路演计时"
                className="w-7 h-7 rounded-md border border-[#E0DDD5] flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="收起路演面板"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2 max-h-[56vh] overflow-y-auto atelier-scroll">
            {ROADSHOW_ACTS.map((act) => {
              const isCurrent = activeAct === act.id;
              return (
                <div
                  key={act.id}
                  className={`p-3 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-white border-[#8A6D3B]'
                      : 'bg-[#FAF9F6] border-[#E6E3DB] hover:border-[#C2BDB2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#161618]">{act.title}</p>
                    <span className="text-[10px] font-mono-num text-[#8A6D3B] shrink-0">
                      {act.timeRange}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#5D5B55] leading-relaxed">{act.script}</p>
                  <div className="mt-2.5 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveAct(act.id);
                        setOpen(false);
                        onRunAct(act.id);
                      }}
                      className="px-3 py-1.5 text-[11px] font-medium rounded-md bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33] transition-colors cursor-pointer"
                    >
                      {act.actionLabel}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-4 py-2.5 border-t border-[#E5E3DC] bg-white flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6E6C66]">评委大屏 + 手机同步验证</span>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#18181B] text-[#18181B] hover:bg-black/5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>弹出手机扫码卡</span>
            </button>
          </div>
        </aside>
      )}

      {/* Zero-External-API Local SVG/Canvas Mobile Companion QR Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-qr-title"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#FAF9F6] border border-[#DDDAD2] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E3DC]">
              <div>
                <h2 id="mobile-qr-title" className="font-display text-xl font-semibold text-[#161618]">
                  手机端同步体验
                </h2>
                <p className="text-[11px] text-[#6E6C66] mt-0.5">
                  评委扫码即刻进入竖屏单手操作与实时试衣
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="关闭扫码弹窗"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A5955] hover:text-[#161618] hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              <div className="p-3 rounded-xl bg-white border border-[#E5E2DA] shadow-xs">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="衣序手机端访问二维码"
                    className="w-52 h-52 block"
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-xs text-[#72706A]">
                    正在生成本地二维码...
                  </div>
                )}
              </div>

              <div className="w-full space-y-2">
                <p className="text-[11px] font-mono-num text-[#686660] break-all px-2">
                  {shareUrl}
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-black/5 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? '已复制链接' : '复制演示地址'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
