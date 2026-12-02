import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Scale,
  ScanLine,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RulesTab = 'flow' | 'ai';

/**
 * 섹션 1-①: 전자칠판(마스터 화면) 미니 목업 SVG
 */
const MasterScreenMockupSvg: React.FC = () => (
  <svg
    viewBox="0 0 460 220"
    className="w-full h-auto rounded-2xl border border-white/10 bg-[#080d1c]"
    role="img"
    aria-label="전자칠판 마스터 화면 예시 목업"
  >
    {/* 전자칠판 상단 프레임 */}
    <rect x="8" y="8" width="444" height="204" rx="14" fill="#0f172a" stroke="#334155" strokeWidth="2.5" />
    {/* 상단 상태 바 */}
    <rect x="10" y="10" width="440" height="26" rx="12" fill="#020617" />
    <circle cx="24" cy="23" r="4" fill="#f43f5e" />
    <text x="34" y="27" fill="#ffffff" fontSize="11" fontWeight="800">
      찍히면 안돼!
    </text>
    <rect x="292" y="15" width="70" height="16" rx="8" fill="#1e293b" stroke="#475569" strokeWidth="1" />
    <text x="327" y="26" textAnchor="middle" fill="#fde047" fontSize="9" fontWeight="800">
      코드 ABCD
    </text>
    <rect x="368" y="15" width="72" height="16" rx="8" fill="#064e3b" stroke="#34d399" strokeWidth="1" />
    <text x="404" y="26" textAnchor="middle" fill="#a7f3d0" fontSize="8.5" fontWeight="700">
      카메라 연결됨
    </text>

    {/* 왼쪽 패널: 대기실 (QR + 제한 시간) */}
    <rect x="20" y="44" width="184" height="156" rx="10" fill="#131c36" stroke="#1e293b" strokeWidth="1.5" />
    <text x="112" y="59" textAnchor="middle" fill="#7dd3fc" fontSize="9.5" fontWeight="800">
      ① 대기실 · QR &amp; 시간 설정
    </text>

    {/* QR 코드 박스 */}
    <rect x="32" y="68" width="76" height="76" rx="8" fill="#ffffff" />
    <g fill="#0f172a">
      {/* 좌상단 파인더 */}
      <rect x="39" y="75" width="18" height="18" rx="2" />
      <rect x="43" y="79" width="10" height="10" fill="#ffffff" />
      <rect x="46" y="82" width="4" height="4" />
      {/* 우상단 파인더 */}
      <rect x="83" y="75" width="18" height="18" rx="2" />
      <rect x="87" y="79" width="10" height="10" fill="#ffffff" />
      <rect x="90" y="82" width="4" height="4" />
      {/* 좌하단 파인더 */}
      <rect x="39" y="119" width="18" height="18" rx="2" />
      <rect x="43" y="123" width="10" height="10" fill="#ffffff" />
      <rect x="46" y="126" width="4" height="4" />
      {/* 데이터 도트 패턴 */}
      <rect x="63" y="77" width="6" height="6" />
      <rect x="72" y="83" width="6" height="6" />
      <rect x="62" y="92" width="8" height="8" />
      <rect x="75" y="98" width="6" height="6" />
      <rect x="41" y="102" width="7" height="7" />
      <rect x="52" y="106" width="6" height="6" />
      <rect x="65" y="112" width="7" height="7" />
      <rect x="82" y="112" width="8" height="8" />
      <rect x="92" y="123" width="8" height="8" />
      <rect x="70" y="127" width="8" height="8" />
    </g>

    {/* 시간 설정 컨트롤 목업 */}
    <rect x="116" y="72" width="78" height="46" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1" />
    <text x="155" y="86" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700">
      제한 시간
    </text>
    <rect x="122" y="93" width="16" height="18" rx="4" fill="#1e293b" />
    <text x="130" y="105" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="800">-</text>
    <text x="155" y="107" textAnchor="middle" fill="#fde047" fontSize="13" fontWeight="900">30초</text>
    <rect x="172" y="93" width="16" height="18" rx="4" fill="#1e293b" />
    <text x="180" y="105" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800">+</text>

    {/* 게임 준비 버튼 목업 */}
    <rect x="116" y="125" width="78" height="22" rx="7" fill="#f43f5e" />
    <text x="155" y="139" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">
      ▶ 게임 준비
    </text>

    <text x="112" y="180" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
      QR 스캔 후 시간 조절 &amp; 시작
    </text>

    {/* 중앙 연결 화살표 */}
    <g>
      <circle cx="222" cy="122" r="14" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
      <path d="M 216 122 L 228 122 M 224 117 L 229 122 L 224 127" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>

    {/* 오른쪽 패널: 결과 갤러리 슬라이드 */}
    <rect x="240" y="44" width="200" height="156" rx="10" fill="#131c36" stroke="#1e293b" strokeWidth="1.5" />
    <text x="340" y="59" textAnchor="middle" fill="#fda4af" fontSize="9.5" fontWeight="800">
      ② 결과 갤러리 · AI 탈락 확인
    </text>

    {/* 상단 AI 판정 배지 */}
    <rect x="278" y="66" width="124" height="17" rx="8.5" fill="#e11d48" />
    <text x="340" y="77.5" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="900">
      🚨 전신 감지됨 (탈락 유력)
    </text>

    {/* 슬라이드 사진 프레임 */}
    <rect x="268" y="88" width="144" height="84" rx="7" fill="#1e293b" stroke="#f43f5e" strokeWidth="1.8" />
    {/* 좌우 화살표 */}
    <circle cx="255" cy="130" r="9" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
    <path d="M 257 126 L 252 130 L 257 134" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <circle cx="425" cy="130" r="9" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
    <path d="M 423 126 L 428 130 L 423 134" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" />

    {/* 미니 교실 사진 속 학생 + 빨간 스켈레톤 */}
    <rect x="275" y="96" width="54" height="32" rx="2" fill="#065f46" opacity="0.55" />
    <rect x="355" y="138" width="46" height="24" rx="2" fill="#78350f" opacity="0.7" />
    {/* 학생 실루엣 & 빨간 뼈대 */}
    <circle cx="338" cy="105" r="7" fill="#ffedd5" />
    <rect x="330" y="114" width="16" height="22" rx="4" fill="#3b82f6" />
    <line x1="334" y1="136" x2="332" y2="160" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
    <line x1="342" y1="136" x2="345" y2="160" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
    {/* AI 빨간 뼈대 오버레이 */}
    <g stroke="#ff2d55" strokeWidth="2" strokeLinecap="round">
      <line x1="338" y1="106" x2="338" y2="132" />
      <line x1="326" y1="120" x2="350" y2="120" />
      <line x1="338" y1="132" x2="332" y2="160" />
      <line x1="338" y1="132" x2="345" y2="160" />
    </g>
    <circle cx="338" cy="106" r="2.8" fill="#fde047" stroke="#ff2d55" strokeWidth="1.2" />
    <circle cx="332" cy="160" r="2.8" fill="#fde047" stroke="#ff2d55" strokeWidth="1.2" />
    <circle cx="345" cy="160" r="2.8" fill="#fde047" stroke="#ff2d55" strokeWidth="1.2" />

    {/* 하단 슬라이드 점들 */}
    <g transform="translate(306, 180)">
      <rect x="0" y="0" width="14" height="10" rx="3" fill="#f43f5e" stroke="#fde047" strokeWidth="1.2" />
      <rect x="18" y="0" width="14" height="10" rx="3" fill="#10b981" opacity="0.7" />
      <rect x="36" y="0" width="14" height="10" rx="3" fill="#f43f5e" opacity="0.7" />
      <rect x="54" y="0" width="14" height="10" rx="3" fill="#10b981" opacity="0.7" />
    </g>
  </svg>
);

/**
 * 섹션 1-②: 술래 스마트폰(단말기 화면) 미니 목업 SVG
 */
const MobileCameraMockupSvg: React.FC = () => (
  <svg
    viewBox="0 0 460 220"
    className="w-full h-auto rounded-2xl border border-white/10 bg-[#080d1c]"
    role="img"
    aria-label="술래 스마트폰 카메라 단말기 예시 목업"
  >
    {/* 배경 장식 */}
    <rect x="8" y="8" width="444" height="204" rx="14" fill="#0f172a" stroke="#334155" strokeWidth="2.5" />

    {/* 좌측 흐름 안내: QR 스캔 -> 3,2,1 카운트다운 */}
    <g transform="translate(26, 28)">
      {/* 스텝 1 박스 */}
      <rect x="0" y="0" width="144" height="68" rx="10" fill="#131c36" stroke="#38bdf8" strokeWidth="1.4" />
      <rect x="12" y="14" width="38" height="38" rx="6" fill="#ffffff" />
      <rect x="17" y="19" width="10" height="10" fill="#0f172a" />
      <rect x="35" y="19" width="10" height="10" fill="#0f172a" />
      <rect x="17" y="37" width="10" height="10" fill="#0f172a" />
      <rect x="31" y="33" width="12" height="12" fill="#0284c7" />
      <text x="60" y="29" fill="#7dd3fc" fontSize="10.5" fontWeight="900">1. QR 스캔 접속</text>
      <text x="60" y="45" fill="#cbd5e1" fontSize="8.5">술래 1대만 연결</text>
      <text x="60" y="57" fill="#34d399" fontSize="8">화면 꺼짐 자동 방지</text>

      {/* 아래 화살표 */}
      <path d="M 72 72 L 72 88 M 67 84 L 72 89 L 77 84" stroke="#fde047" strokeWidth="2.2" fill="none" strokeLinecap="round" />

      {/* 스텝 2 박스 */}
      <rect x="0" y="94" width="144" height="68" rx="10" fill="#131c36" stroke="#fb7185" strokeWidth="1.4" />
      <circle cx="30" cy="128" r="19" fill="#be123c" opacity="0.35" stroke="#fb7185" strokeWidth="2" />
      <text x="30" y="134" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900">3</text>
      <text x="58" y="122" fill="#fda4af" fontSize="10.5" fontWeight="900">2. 카운트다운 후</text>
      <text x="58" y="137" fill="#cbd5e1" fontSize="8.5">즉시 후면 카메라 ON</text>
      <text x="58" y="150" fill="#fde047" fontSize="8.5" fontWeight="700">셔터 딜레이 0초!</text>
    </g>

    {/* 중앙 연결 화살표 */}
    <path d="M 180 110 L 210 110 M 204 104 L 211 110 L 204 116" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />

    {/* 중앙 세로형 스마트폰 프레임 */}
    <g transform="translate(222, 18)">
      {/* 폰 외곽 */}
      <rect x="0" y="0" width="112" height="184" rx="18" fill="#020617" stroke="#64748b" strokeWidth="3" />
      {/* 상단 노치 */}
      <rect x="38" y="6" width="36" height="6" rx="3" fill="#1e293b" />
      {/* 카메라 뷰파인더 화면 */}
      <rect x="7" y="16" width="98" height="158" rx="11" fill="#1e293b" />
      {/* 교실 뷰파인더 배경 */}
      <rect x="13" y="42" width="50" height="30" rx="2" fill="#065f46" opacity="0.6" />
      <rect x="68" y="46" width="32" height="44" rx="2" fill="#334155" />
      {/* 뛰는 학생 실루엣 */}
      <circle cx="52" cy="72" r="8" fill="#ffedd5" />
      <rect x="44" y="81" width="16" height="24" rx="5" fill="#60a5fa" />
      <path d="M 48 105 L 42 126 M 56 105 L 64 124" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />

      {/* 뷰파인더 코너 브래킷 */}
      <g stroke="#ffffff" strokeWidth="1.5" fill="none" opacity="0.65">
        <path d="M 16 52 L 16 44 L 24 44" />
        <path d="M 96 52 L 96 44 L 88 44" />
        <path d="M 16 116 L 16 124 L 24 124" />
        <path d="M 96 116 L 96 124 L 88 124" />
      </g>

      {/* HUD: 남은 시간 & 촬영 매수 */}
      <rect x="12" y="21" width="34" height="16" rx="6" fill="#000000" opacity="0.75" />
      <text x="29" y="32" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900">24초</text>

      <rect x="54" y="21" width="46" height="16" rx="6" fill="#000000" opacity="0.75" />
      <text x="77" y="32" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="900">7 / 20</text>

      {/* 하단 대형 셔터 버튼 */}
      <rect x="7" y="130" width="98" height="44" rx="8" fill="#020617" opacity="0.8" />
      <circle cx="56" cy="152" r="15" fill="none" stroke="#ffffff" strokeWidth="2.8" />
      <circle cx="56" cy="152" r="11" fill="#ffffff" />
      {/* 셔터 반짝임 */}
      <polygon points="78,136 80,141 85,143 80,145 78,150 76,145 71,143 76,141" fill="#fde047" />
    </g>

    {/* 우측 포인트 콜아웃 */}
    <g transform="translate(346, 36)">
      <rect x="0" y="0" width="94" height="62" rx="10" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.2" />
      <text x="47" y="22" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="900">최대 20장</text>
      <text x="47" y="38" textAnchor="middle" fill="#e2e8f0" fontSize="8.5">로컬 즉시 저장</text>
      <text x="47" y="51" textAnchor="middle" fill="#94a3b8" fontSize="8">흔들림 최소화</text>

      <rect x="0" y="78" width="94" height="68" rx="10" fill="#1e293b" stroke="#34d399" strokeWidth="1.2" />
      <text x="47" y="100" textAnchor="middle" fill="#34d399" fontSize="10" fontWeight="900">종료 시 일괄 전송</text>
      <text x="47" y="116" textAnchor="middle" fill="#e2e8f0" fontSize="8.5">자동 압축 업로드</text>
      <text x="47" y="130" textAnchor="middle" fill="#94a3b8" fontSize="8">전송 후 즉시 삭제</text>
    </g>
  </svg>
);

/**
 * 섹션 2-①: ❌ 탈락 - 전신 노출 SVG 일러스트 (머리부터 발목까지 온전히 노출 + 빨간 AI 뼈대)
 */
const FullBodyCaughtSvg: React.FC = () => (
  <svg
    viewBox="0 0 280 230"
    className="w-full h-auto rounded-2xl border-2 border-rose-500/80 bg-[#0d1428]"
    role="img"
    aria-label="전신 노출 탈락 예시 일러스트"
  >
    {/* 교실 배경 */}
    <rect x="0" y="0" width="280" height="230" fill="#131c36" />
    <rect x="20" y="34" width="120" height="72" rx="4" fill="#064e3b" opacity="0.45" stroke="#047857" strokeWidth="1.5" />
    <rect x="168" y="38" width="88" height="66" rx="4" fill="#1e3a5f" opacity="0.5" stroke="#38bdf8" strokeWidth="1" />
    {/* 바닥선 */}
    <rect x="0" y="182" width="280" height="48" fill="#1e293b" />
    <line x1="0" y1="182" x2="280" y2="182" stroke="#475569" strokeWidth="1.5" />

    {/* 카메라 뷰파인더 코너 브래킷 */}
    <g stroke="#fb7185" strokeWidth="3" fill="none">
      <path d="M 14 48 L 14 34 L 30 34" />
      <path d="M 266 48 L 266 34 L 250 34" />
      <path d="M 14 202 L 14 216 L 30 216" />
      <path d="M 266 202 L 266 216 L 250 216" />
    </g>

    {/* 상단 빨간 판정 배지 */}
    <rect x="44" y="8" width="192" height="24" rx="12" fill="#e11d48" />
    <text x="140" y="24" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">
      🚨 전신 감지됨 (탈락)
    </text>

    {/* 학생 캐릭터 (머리부터 발목·운동화까지 프레임 내부에 완전히 노출) */}
    <ellipse cx="140" cy="204" rx="34" ry="6" fill="#020617" opacity="0.55" />
    {/* 다리 & 발목 & 운동화 */}
    <path d="M 130 144 L 124 194" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
    <path d="M 150 144 L 156 194" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
    <ellipse cx="120" cy="200" rx="11" ry="5.5" fill="#e11d48" />
    <ellipse cx="160" cy="200" rx="11" ry="5.5" fill="#e11d48" />

    {/* 상체 (교복 셔츠 & 가디건) */}
    <rect x="118" y="92" width="44" height="54" rx="10" fill="#3b82f6" />
    <path d="M 133 92 L 140 108 L 147 92 Z" fill="#ffffff" />
    <path d="M 138 102 L 142 102 L 141 118 L 139 118 Z" fill="#f43f5e" />

    {/* 양팔 (깜짝 놀라 든 포즈) */}
    <path d="M 118 100 L 95 118 L 90 132" stroke="#3b82f6" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <circle cx="89" cy="134" r="5.5" fill="#ffedd5" />
    <path d="M 162 100 L 185 118 L 190 132" stroke="#3b82f6" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <circle cx="191" cy="134" r="5.5" fill="#ffedd5" />

    {/* 머리 & 놀란 표정 */}
    <circle cx="140" cy="70" r="20" fill="#ffedd5" />
    <path d="M 119 69 C 120 46, 160 46, 161 69 C 154 62, 146 60, 140 62 C 133 60, 126 62, 119 69 Z" fill="#1e1b4b" />
    <circle cx="133" cy="72" r="2.4" fill="#0f172a" />
    <circle cx="147" cy="72" r="2.4" fill="#0f172a" />
    <ellipse cx="140" cy="80" rx="4" ry="5" fill="#be123c" />

    {/* 빨간 AI 스켈레톤(뼈대) 선 오버레이 */}
    <g stroke="#ff2d55" strokeWidth="3.2" strokeLinecap="round" opacity="0.95">
      <line x1="140" y1="72" x2="140" y2="98" />
      <line x1="120" y1="100" x2="160" y2="100" />
      <line x1="120" y1="100" x2="96" y2="118" />
      <line x1="96" y1="118" x2="90" y2="133" />
      <line x1="160" y1="100" x2="184" y2="118" />
      <line x1="184" y1="118" x2="190" y2="133" />
      <line x1="120" y1="100" x2="128" y2="144" />
      <line x1="160" y1="100" x2="152" y2="144" />
      <line x1="128" y1="144" x2="152" y2="144" />
      <line x1="128" y1="144" x2="126" y2="170" />
      <line x1="126" y1="170" x2="124" y2="195" />
      <line x1="152" y1="144" x2="154" y2="170" />
      <line x1="154" y1="170" x2="156" y2="195" />
    </g>

    {/* 관절 점 (특히 머리 & 발목 노란 하이라이트) */}
    <g fill="#fff1f2" stroke="#ff2d55" strokeWidth="1.8">
      <circle cx="120" cy="100" r="3.5" />
      <circle cx="160" cy="100" r="3.5" />
      <circle cx="96" cy="118" r="3.2" />
      <circle cx="184" cy="118" r="3.2" />
      <circle cx="128" cy="144" r="3.5" />
      <circle cx="152" cy="144" r="3.5" />
      <circle cx="126" cy="170" r="3.5" />
      <circle cx="154" cy="170" r="3.5" />
    </g>
    {/* 핵심 판정 관절: 머리(코/눈) & 발목 강조 */}
    <circle cx="140" cy="72" r="6" fill="#fde047" stroke="#ff2d55" strokeWidth="2.4" />
    <circle cx="124" cy="195" r="6" fill="#fde047" stroke="#ff2d55" strokeWidth="2.4" />
    <circle cx="156" cy="195" r="6" fill="#fde047" stroke="#ff2d55" strokeWidth="2.4" />

    {/* 머리 / 발목 포착 콜아웃 라벨 */}
    <g>
      <rect x="182" y="58" width="72" height="22" rx="6" fill="#be123c" />
      <text x="218" y="73" textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="900">
        머리 포착 ✓
      </text>
      <line x1="182" y1="69" x2="148" y2="72" stroke="#fde047" strokeWidth="1.6" strokeDasharray="3 2" />

      <rect x="182" y="183" width="72" height="22" rx="6" fill="#be123c" />
      <text x="218" y="198" textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="900">
        발목 포착 ✓
      </text>
      <line x1="182" y1="194" x2="164" y2="195" stroke="#fde047" strokeWidth="1.6" strokeDasharray="3 2" />
    </g>
  </svg>
);

/**
 * 섹션 2-②: ⭕ 생존 - 상반신/일부만 노출 SVG 일러스트 (하단 프레임에서 무릎/허리 아래 잘림)
 */
const UpperBodyOnlySafeSvg: React.FC = () => (
  <svg
    viewBox="0 0 280 230"
    className="w-full h-auto rounded-2xl border-2 border-emerald-500/75 bg-[#0d1428]"
    role="img"
    aria-label="상반신만 노출되어 생존한 예시 일러스트"
  >
    <defs>
      <clipPath id="upperFrameClip">
        <rect x="10" y="32" width="260" height="172" rx="6" />
      </clipPath>
    </defs>

    {/* 배경 */}
    <rect x="0" y="0" width="280" height="230" fill="#131c36" />
    <rect x="20" y="34" width="120" height="72" rx="4" fill="#064e3b" opacity="0.45" stroke="#047857" strokeWidth="1.5" />
    <rect x="168" y="38" width="88" height="66" rx="4" fill="#1e3a5f" opacity="0.5" stroke="#38bdf8" strokeWidth="1" />

    {/* 상단 초록 판정 배지 */}
    <rect x="44" y="8" width="192" height="24" rx="12" fill="#059669" />
    <text x="140" y="24" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">
      ✅ 전신 미감지 (생존)
    </text>

    {/* 프레임 내부에 클리핑된 큰 상반신 캐릭터 (허리/무릎 아래가 프레임 하단에서 잘림) */}
    <g clipPath="url(#upperFrameClip)">
      {/* 상체 (클로즈업) */}
      <rect x="104" y="114" width="72" height="92" rx="16" fill="#3b82f6" />
      <path d="M 128 114 L 140 138 L 152 114 Z" fill="#ffffff" />
      <path d="M 137 128 L 143 128 L 142 154 L 138 154 Z" fill="#10b981" />
      {/* 팔 */}
      <path d="M 104 126 L 74 156 L 72 198" stroke="#3b82f6" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M 176 126 L 206 156 L 208 198" stroke="#3b82f6" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" fill="none" />

      {/* 머리 & 안도하는 웃는 표정 */}
      <circle cx="140" cy="84" r="30" fill="#ffedd5" />
      <path d="M 109 82 C 110 48, 170 48, 171 82 C 160 72, 150 69, 140 72 C 130 69, 120 72, 109 82 Z" fill="#1e1b4b" />
      <path d="M 125 84 Q 130 79 135 84" stroke="#0f172a" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <path d="M 145 84 Q 150 79 155 84" stroke="#0f172a" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <path d="M 132 95 Q 140 103 148 95" stroke="#047857" strokeWidth="2.6" fill="none" strokeLinecap="round" />

      {/* 초록색 AI 상반신 관절 & 뼈대 */}
      <g stroke="#34d399" strokeWidth="3.2" strokeLinecap="round">
        <line x1="140" y1="86" x2="140" y2="124" />
        <line x1="108" y1="126" x2="172" y2="126" />
        <line x1="108" y1="126" x2="76" y2="158" />
        <line x1="172" y1="126" x2="204" y2="158" />
        <line x1="108" y1="126" x2="118" y2="196" />
        <line x1="172" y1="126" x2="162" y2="196" />
        <line x1="118" y1="196" x2="162" y2="196" />
      </g>
      <g fill="#d1fae5" stroke="#10b981" strokeWidth="2">
        <circle cx="140" cy="86" r="5" />
        <circle cx="108" cy="126" r="4.5" />
        <circle cx="172" cy="126" r="4.5" />
        <circle cx="76" cy="158" r="4.2" />
        <circle cx="204" cy="158" r="4.2" />
        <circle cx="118" cy="196" r="4.2" />
        <circle cx="162" cy="196" r="4.2" />
      </g>
    </g>

    {/* 카메라 뷰파인더 코너 브래킷 + 하단 절단 경계선 */}
    <g stroke="#34d399" strokeWidth="3" fill="none">
      <path d="M 14 48 L 14 34 L 30 34" />
      <path d="M 266 48 L 266 34 L 250 34" />
      <path d="M 14 190 L 14 204 L 30 204" />
      <path d="M 266 190 L 266 204 L 250 204" />
    </g>
    <line x1="16" y1="204" x2="264" y2="204" stroke="#fde047" strokeWidth="2" strokeDasharray="6 4" />

    {/* 하단 발목 미감지 안내 바 */}
    <rect x="52" y="207" width="176" height="19" rx="9.5" fill="#064e3b" stroke="#34d399" strokeWidth="1.2" />
    <text x="140" y="220" textAnchor="middle" fill="#a7f3d0" fontSize="10" fontWeight="900">
      발목이 프레임 밖으로 잘림 → 생존!
    </text>
  </svg>
);

/**
 * 섹션 2-③: ⭕ 생존 - 책상·사물함 뒤 엄폐 SVG 일러스트 (하체/발목 가려짐)
 */
const BehindCoverSafeSvg: React.FC = () => (
  <svg
    viewBox="0 0 280 230"
    className="w-full h-auto rounded-2xl border-2 border-emerald-500/75 bg-[#0d1428]"
    role="img"
    aria-label="교실 책상과 사물함 뒤에 숨어 하체가 가려진 생존 예시 일러스트"
  >
    {/* 배경 */}
    <rect x="0" y="0" width="280" height="230" fill="#131c36" />
    <rect x="0" y="184" width="280" height="46" fill="#1e293b" />
    <line x1="0" y1="184" x2="280" y2="184" stroke="#475569" strokeWidth="1.5" />

    {/* 오른쪽 배경 사물함 */}
    <g transform="translate(194, 52)">
      <rect x="0" y="0" width="66" height="136" rx="4" fill="#334155" stroke="#64748b" strokeWidth="2" />
      <line x1="0" y1="45" x2="66" y2="45" stroke="#475569" strokeWidth="2" />
      <line x1="0" y1="90" x2="66" y2="90" stroke="#475569" strokeWidth="2" />
      <rect x="50" y="18" width="5" height="12" rx="2" fill="#94a3b8" />
      <rect x="50" y="63" width="5" height="12" rx="2" fill="#94a3b8" />
      <rect x="50" y="108" width="5" height="12" rx="2" fill="#94a3b8" />
      <text x="33" y="128" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="700">
        사물함
      </text>
    </g>

    {/* 상단 초록 판정 배지 */}
    <rect x="44" y="8" width="192" height="24" rx="12" fill="#059669" />
    <text x="140" y="24" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="900">
      ✅ 전신 미감지 (생존)
    </text>

    {/* 책상 뒤에 숨은 학생 (상체 일부와 머리만 빼꼼!) */}
    <g>
      {/* 상체 일부 */}
      <rect x="86" y="102" width="48" height="42" rx="10" fill="#3b82f6" />
      <path d="M 102 102 L 110 116 L 118 102 Z" fill="#ffffff" />
      {/* 책상 위를 잡은 양손 */}
      <circle cx="88" cy="126" r="6" fill="#ffedd5" />
      <circle cx="132" cy="126" r="6" fill="#ffedd5" />
      {/* 머리 & 윙크하며 숨는 표정 */}
      <circle cx="110" cy="82" r="21" fill="#ffedd5" />
      <path d="M 88 81 C 89 56, 131 56, 132 81 C 124 73, 117 71, 110 74 C 103 71, 96 73, 88 81 Z" fill="#1e1b4b" />
      <circle cx="103" cy="84" r="2.5" fill="#0f172a" />
      <path d="M 113 84 Q 118 80 122 84" stroke="#0f172a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M 105 93 Q 110 98 115 93" stroke="#047857" strokeWidth="2.2" fill="none" strokeLinecap="round" />

      {/* 드러난 상체에만 초록색 AI 관절 표시 */}
      <g stroke="#34d399" strokeWidth="2.8" strokeLinecap="round">
        <line x1="110" y1="84" x2="110" y2="108" />
        <line x1="92" y1="108" x2="128" y2="108" />
        <line x1="92" y1="108" x2="88" y2="124" />
        <line x1="128" y1="108" x2="132" y2="124" />
      </g>
      <g fill="#d1fae5" stroke="#10b981" strokeWidth="1.8">
        <circle cx="110" cy="84" r="4.5" />
        <circle cx="92" cy="108" r="3.8" />
        <circle cx="128" cy="108" r="3.8" />
      </g>
    </g>

    {/* 앞쪽 교실 책상 (하체 & 발목을 완벽히 엄폐!) */}
    <g transform="translate(36, 124)">
      {/* 책상 상판 */}
      <rect x="0" y="0" width="148" height="14" rx="4" fill="#d97706" stroke="#fbbf24" strokeWidth="1.5" />
      {/* 책상 앞 가림판 */}
      <rect x="8" y="14" width="132" height="58" rx="3" fill="#92400e" stroke="#b45309" strokeWidth="1.8" />
      {/* 책상 다리 */}
      <rect x="10" y="14" width="8" height="72" rx="2" fill="#475569" />
      <rect x="130" y="14" width="8" height="72" rx="2" fill="#475569" />
      {/* 엄폐 라벨 */}
      <rect x="26" y="30" width="96" height="26" rx="13" fill="#064e3b" stroke="#34d399" strokeWidth="1.4" />
      <text x="74" y="47" textAnchor="middle" fill="#a7f3d0" fontSize="10.5" fontWeight="900">
        🛡 하체·발목 엄폐!
      </text>
    </g>

    {/* 카메라 뷰파인더 코너 브래킷 */}
    <g stroke="#34d399" strokeWidth="3" fill="none">
      <path d="M 14 48 L 14 34 L 30 34" />
      <path d="M 266 48 L 266 34 L 250 34" />
      <path d="M 14 202 L 14 216 L 30 216" />
      <path d="M 266 202 L 266 216 L 250 216" />
    </g>
  </svg>
);

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<RulesTab>('flow');

  // ESC 및 좌/우 화살표 단축키 지원
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        setActiveTab('ai');
      } else if (e.key === 'ArrowLeft') {
        setActiveTab('flow');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 md:p-6 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div
        className="animate-modal-enter relative flex h-[90vh] max-h-[820px] w-[95vw] max-w-6xl flex-col overflow-hidden rounded-[2rem] border border-white/15 bg-[#0d1428] text-white shadow-[0_28px_90px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 & 탭 전환 바 */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-slate-950/75 px-7 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 shadow-lg shadow-rose-500/25">
              <BookOpen className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2
                id="rules-modal-title"
                className="font-display text-3xl leading-none text-white"
              >
                게임 규칙 설명
              </h2>
              <p className="mt-1 text-xs font-semibold text-slate-400">
                찍히면 안돼! (Don&apos;t Get Caught!) 교실 플레이 가이드
              </p>
            </div>
          </div>

          {/* 2개의 대형 메인 탭 */}
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('flow')}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-base font-extrabold transition cursor-pointer ${
                activeTab === 'flow'
                  ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/30'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Monitor className="h-4 w-4" />
              <span>1. 기본 게임 흐름</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-base font-extrabold transition cursor-pointer ${
                activeTab === 'ai'
                  ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-lg shadow-rose-500/30'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <ScanLine className="h-4 w-4" />
              <span>2. AI 전신 포착 판정 기준</span>
            </button>
          </div>

          {/* 우측 상단 닫기(X) 버튼 */}
          <button
            type="button"
            onClick={onClose}
            aria-label="규칙 설명 닫기"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-white transition cursor-pointer"
          >
            <X className="h-6 w-6" />
          </button>
        </header>

        {/* 중앙 메인 콘텐츠 영역 (스크롤 없이 전자칠판 한 화면 맞춤) */}
        <div className="flex flex-1 flex-col justify-center overflow-hidden px-7 py-5">
          {/* ================= 섹션 1: 기본 게임 흐름 ================= */}
          {activeTab === 'flow' && (
            <div className="grid h-full grid-cols-2 items-stretch gap-6">
              {/* 카드 1: 전자칠판 (마스터 화면) */}
              <div className="flex flex-col justify-between rounded-3xl border border-sky-400/25 bg-slate-900/75 p-5 shadow-xl">
                <div>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                      <Monitor className="h-5 w-5" />
                    </span>
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                        MASTER DISPLAY
                      </span>
                      <h3 className="font-display text-2xl leading-tight text-white">
                        전자칠판 (마스터 화면)
                      </h3>
                    </div>
                  </div>

                  <MasterScreenMockupSvg />
                </div>

                <p className="mt-4 rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-3 text-base font-semibold leading-relaxed text-slate-200">
                  교실 코드와 <span className="text-sky-300 font-extrabold">QR 코드</span>를 띄우고{' '}
                  <span className="text-amber-300 font-extrabold">제한 시간</span>을 설정한 뒤, 라운드가 끝나면 촬영된 사진들을 슬라이드로 넘기며{' '}
                  <span className="text-rose-300 font-extrabold">탈락자</span>를 확인합니다.
                </p>
              </div>

              {/* 카드 2: 술래 스마트폰 (단말기 화면) */}
              <div className="flex flex-col justify-between rounded-3xl border border-rose-400/25 bg-slate-900/75 p-5 shadow-xl">
                <div>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-400">
                        TAGGER CAMERA
                      </span>
                      <h3 className="font-display text-2xl leading-tight text-white">
                        술래 스마트폰 (단말기 화면)
                      </h3>
                    </div>
                  </div>

                  <MobileCameraMockupSvg />
                </div>

                <p className="mt-4 rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-3 text-base font-semibold leading-relaxed text-slate-200">
                  QR 코드로 접속한 뒤 <span className="text-amber-300 font-extrabold">3초 카운트다운</span>이 끝나면 카메라 화면과 셔터 버튼이 나타나며, 제한 시간 동안{' '}
                  <span className="text-sky-300 font-extrabold">최대 20장</span>까지 지연 없이 순간 포착합니다.
                </p>
              </div>
            </div>
          )}

          {/* ================= 섹션 2: AI 전신 포착 판정 기준 ================= */}
          {activeTab === 'ai' && (
            <div className="grid h-full grid-cols-3 items-stretch gap-5">
              {/* 비교 1: ❌ 탈락 - 전신 노출 */}
              <div className="flex flex-col justify-between rounded-3xl border-2 border-rose-500/50 bg-rose-950/20 p-4 shadow-xl">
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-display text-2xl text-rose-300">
                      ❌ 탈락 · 전신 노출
                    </span>
                    <span className="rounded-full bg-rose-500/25 border border-rose-400/50 px-2.5 py-0.5 text-xs font-black text-rose-200">
                      OUT
                    </span>
                  </div>
                  <FullBodyCaughtSvg />
                </div>

                <p className="mt-3 rounded-2xl border border-rose-400/25 bg-slate-950/75 px-3.5 py-3 text-[15px] font-bold leading-snug text-rose-100">
                  머리 끝부터 <span className="text-amber-300">발목까지</span> 모두 프레임 안에 찍히면 AI가 전신으로 판정합니다!
                </p>
              </div>

              {/* 비교 2: ⭕ 생존 - 상반신/일부만 노출 */}
              <div className="flex flex-col justify-between rounded-3xl border-2 border-emerald-500/45 bg-emerald-950/15 p-4 shadow-xl">
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-display text-2xl text-emerald-300">
                      ⭕ 생존 · 일부 노출
                    </span>
                    <span className="rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-xs font-black text-emerald-200">
                      SAFE
                    </span>
                  </div>
                  <UpperBodyOnlySafeSvg />
                </div>

                <p className="mt-3 rounded-2xl border border-emerald-400/25 bg-slate-950/75 px-3.5 py-3 text-[15px] font-bold leading-snug text-emerald-100">
                  <span className="text-amber-300">발목이 화면 밖</span>으로 잘리거나 상반신만 찍히면 생존!
                </p>
              </div>

              {/* 비교 3: ⭕ 생존 - 사물 뒤 엄폐 */}
              <div className="flex flex-col justify-between rounded-3xl border-2 border-emerald-500/45 bg-emerald-950/15 p-4 shadow-xl">
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-display text-2xl text-emerald-300">
                      ⭕ 생존 · 사물 뒤 엄폐
                    </span>
                    <span className="rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-xs font-black text-emerald-200">
                      SAFE
                    </span>
                  </div>
                  <BehindCoverSafeSvg />
                </div>

                <p className="mt-3 rounded-2xl border border-emerald-400/25 bg-slate-950/75 px-3.5 py-3 text-[15px] font-bold leading-snug text-emerald-100">
                  책상, 의자, 사물함 뒤에 <span className="text-amber-300">발목과 하체</span>를 숨기면 AI에 전신으로 포착되지 않습니다!
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ================= 섹션 3: 핵심 규칙 요약 (하단 상시 노출) ================= */}
        <section className="shrink-0 border-t border-white/10 bg-slate-900/75 px-7 py-3.5">
          <div className="grid grid-cols-3 gap-4">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                <Camera className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-sky-200">
                  라운드당 최대 20장 촬영 제한
                </p>
                <p className="text-xs text-slate-400">
                  20장 도달 또는 시간 종료 시 즉시 마감
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-amber-200">
                  최종 1명이 남을 때까지 진행
                </p>
                <p className="text-xs text-slate-400">
                  라운드마다 탈락자를 확인하고 다음 라운드 도전
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
                <Scale className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-rose-200">
                  AI는 보조 수단 · 최종 판정 우선
                </p>
                <p className="text-xs text-slate-400">
                  애매한 사진은 다수결 또는 선생님 판정 우선
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 하단 푸터: 탭 전환 & 확인(닫기) 버튼 */}
        <footer className="flex shrink-0 items-center justify-between border-t border-white/10 bg-slate-950/90 px-7 py-3.5">
          <div>
            {activeTab === 'flow' ? (
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-5 py-2.5 text-base font-extrabold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
              >
                <span>다음: AI 전신 판정 기준 보기</span>
                <ChevronRight className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('flow')}
                className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-5 py-2.5 text-base font-extrabold text-sky-200 hover:bg-sky-500/25 transition cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
                <span>이전: 기본 게임 흐름 보기</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-8 py-2.5 text-lg font-black text-white shadow-[0_8px_24px_rgba(16,185,129,0.4)] hover:brightness-110 active:scale-95 transition cursor-pointer"
          >
            <Check className="h-5 w-5 stroke-[3]" />
            <span>확인 (닫기)</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
