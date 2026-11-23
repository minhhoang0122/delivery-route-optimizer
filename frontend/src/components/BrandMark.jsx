// Dấu hiệu của hệ thống: bốn tuyến tỏa ra từ kho, dùng đúng bốn màu tuyến trên bản đồ.
const ROUTES = [
  ['M7 12 L12 5 L21 5', 'var(--route-1)'],
  ['M7 12 L14 9.5 L21 9.5', 'var(--route-2)'],
  ['M7 12 L14 14.5 L21 14.5', 'var(--route-3)'],
  ['M7 12 L12 19 L21 19', 'var(--route-4)'],
]

export default function BrandMark({ size = 22, stroke = 1.8, depot = 'currentColor', className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ROUTES.map(([d, c]) => (
        <g key={d}>
          <path d={d} fill="none" stroke={c} strokeWidth={stroke} strokeLinejoin="round" />
          <circle cx="21" cy={d.split(' ').at(-1)} r={stroke * 0.8} fill={c} />
        </g>
      ))}
      <rect x="3" y="9.5" width="5" height="5" fill={depot} />
    </svg>
  )
}
