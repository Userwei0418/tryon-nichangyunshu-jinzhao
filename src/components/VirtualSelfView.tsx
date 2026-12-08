import { useRef } from 'react';
import { ArrowRight, Upload } from 'lucide-react';
import type { HairStyleId, VirtualSelfProfile } from '../types/wardrobe';
import {
  BODY_PRESETS,
  computeBodyRigScales,
  SKIN_TONE_PRESETS,
} from '../utils/wardrobeLogic';
import { detectPortraitSkinTone, fileToDataUrl } from '../utils/fabricScanner';

interface VirtualSelfViewProps {
  profile: VirtualSelfProfile;
  onUpdateProfile: (patch: Partial<VirtualSelfProfile>) => void;
  onGoToStudio: () => void;
}

const HAIR_OPTIONS: Array<{ id: HairStyleId; label: string; desc: string }> = [
  { id: 'sleek-bob', label: '齐肩波波', desc: '利落顺滑齐肩轮廓' },
  { id: 'long-straight', label: '及腰长直', desc: '微风下可轻摆长发' },
  { id: 'updo-bun', label: '盘发丸子', desc: '配黄铜发簪露颈线' },
  { id: 'short-crop', label: '利落短发', desc: '中性建筑感短发' },
];

export function VirtualSelfView({
  profile,
  onUpdateProfile,
  onGoToStudio,
}: VirtualSelfViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rigScales = computeBodyRigScales(profile);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const skinHex = await detectPortraitSkinTone(dataUrl);
      onUpdateProfile({ portraitDataUrl: dataUrl, skinToneHex: skinHex });
    } catch {
      // ignore invalid image
    }
    e.target.value = '';
  };

  return (
    <main className="max-w-[1260px] mx-auto px-6 lg:px-10 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E3E0D8]">
        <div>
          <p className="text-xs text-[#737069]">个人数字人体档案 · 实时同步至 3D 试衣舞台</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#161618] mt-1">
            我的虚拟分身校准
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoToStudio}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#F4F4F2] bg-[#18181B] hover:bg-[#2E2E33] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>进入智能试衣镜查看</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-stretch">
        {/* Left: Personal Portrait Reference + Anthropometric Ratio Summary */}
        <section className="lg:col-span-5 rounded-xl border border-[#E5E2DA] bg-white p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-sm font-semibold text-[#161618]">形象照片与肤色映射</h2>
            <p className="text-xs text-[#6E6C66] mt-1">
              上传一张自然光下的本人半身或全身照，系统会自动采样肤色并在试衣间展示个人形象标识。
            </p>

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="sr-only"
              id="full-portrait-upload"
            />

            <div className="mt-4 aspect-[4/3] rounded-lg overflow-hidden border border-[#E5E2DA] bg-[#F3F2EE] flex items-center justify-center relative">
              {profile.portraitDataUrl ? (
                <img
                  src={profile.portraitDataUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-6">
                  <div
                    className="w-16 h-16 rounded-full mx-auto border border-black/10 flex items-center justify-center font-display text-2xl text-[#161618]/60"
                    style={{ backgroundColor: profile.skinToneHex }}
                  >
                    我
                  </div>
                  <p className="mt-3 text-xs font-medium text-[#4A4945]">
                    尚未上传本人参考照片
                  </p>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-[#F4F4F2] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{profile.portraitDataUrl ? '更换参考照' : '上传本人照片'}</span>
              </button>
              {profile.portraitDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ portraitDataUrl: null })}
                  className="px-3 py-2 text-xs text-[#6E6C66] hover:text-[#161618] cursor-pointer"
                >
                  清除照片
                </button>
              )}
            </div>
          </div>

          {/* Live Rig Scale Telemetry */}
          <div className="pt-5 border-t border-[#ECEAE2]">
            <h3 className="text-xs font-semibold text-[#161618] mb-3">当前 3D 骨架比例</h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F7F6F2]">
                <dt className="text-[#72706A]">身高倍率</dt>
                <dd className="font-mono-num text-base font-semibold text-[#161618] mt-0.5">
                  {rigScales.heightScale.toFixed(2)}×
                </dd>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F6F2]">
                <dt className="text-[#72706A]">肩臀比</dt>
                <dd className="font-mono-num text-base font-semibold text-[#161618] mt-0.5">
                  {(profile.shoulderCm / profile.hipCm).toFixed(2)}
                </dd>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F6F2]">
                <dt className="text-[#72706A]">腰臀比</dt>
                <dd className="font-mono-num text-base font-semibold text-[#161618] mt-0.5">
                  {(profile.waistCm / profile.hipCm).toFixed(2)}
                </dd>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F6F2]">
                <dt className="text-[#72706A]">腿部纵深系数</dt>
                <dd className="font-mono-num text-base font-semibold text-[#161618] mt-0.5">
                  {rigScales.legHeightScale.toFixed(2)}×
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Right: Full Anthropometric Controls */}
        <section className="lg:col-span-7 rounded-xl border border-[#E5E2DA] bg-white p-6 space-y-6">
          <div>
            <label
              htmlFor="avatar-display-name"
              className="block text-xs font-semibold text-[#161618] mb-1.5"
            >
              分身名称
            </label>
            <input
              id="avatar-display-name"
              type="text"
              value={profile.displayName}
              onChange={(e) => onUpdateProfile({ displayName: e.target.value })}
              className="w-full max-w-xs px-3.5 py-2 text-sm rounded-lg border border-[#DAD7CF] bg-[#FAF9F6] text-[#161618] focus:outline-none focus:border-[#18181B]"
            />
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[#161618] mb-2.5">体型预设模板</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BODY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdateProfile(preset.values)}
                  className="p-3.5 text-left rounded-lg border border-[#E5E2DA] hover:border-[#18181B] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#161618]">{preset.label}</span>
                    <span className="text-xs font-mono-num text-[#72706A]">
                      {preset.values.heightCm} cm
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6E6C66]">{preset.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-[#ECEAE2]">
            {(
              [
                ['heightCm', '身高', 152, 192],
                ['shoulderCm', '肩宽', 35, 52],
                ['waistCm', '腰围', 56, 94],
                ['hipCm', '臀围', 82, 116],
              ] as const
            ).map(([key, label, min, max]) => (
              <div key={key}>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor={`page-slider-${key}`} className="font-medium text-[#4A4945]">
                    {label}
                  </label>
                  <span className="font-mono-num font-semibold text-[#161618]">
                    {profile[key]} cm
                  </span>
                </div>
                <input
                  id={`page-slider-${key}`}
                  type="range"
                  min={min}
                  max={max}
                  value={profile[key]}
                  onChange={(e) => onUpdateProfile({ [key]: Number(e.target.value) })}
                  className="atelier-range"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-[#ECEAE2]">
            <div>
              <p className="text-xs font-semibold text-[#161618] mb-2.5">肤色选项</p>
              <div className="flex flex-wrap gap-2.5">
                {SKIN_TONE_PRESETS.map((tone) => {
                  const active = profile.skinToneHex.toUpperCase() === tone.hex.toUpperCase();
                  return (
                    <button
                      key={tone.hex}
                      type="button"
                      onClick={() => onUpdateProfile({ skinToneHex: tone.hex })}
                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        active
                          ? 'border-[#18181B] bg-[#F4F4F2] font-medium text-[#161618]'
                          : 'border-[#E5E2DA] text-[#5D5B55] hover:border-[#ABA79D]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span>{tone.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#161618] mb-2.5">发型剪影</p>
              <div className="grid grid-cols-2 gap-2">
                {HAIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateProfile({ hairStyle: opt.id })}
                    className={`p-2.5 text-left rounded-lg border cursor-pointer transition-colors ${
                      profile.hairStyle === opt.id
                        ? 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : 'bg-white text-[#161618] border-[#E5E2DA] hover:border-[#18181B]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        profile.hairStyle === opt.id ? 'text-[#C8C6C0]' : 'text-[#76746E]'
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
