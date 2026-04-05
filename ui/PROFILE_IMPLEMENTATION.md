# 🚀 Gamified Profile & Redeem Store Implementation

## 🎯 Objective
Transform the standard user profile into a **competitive identity hub** (inspired by fitness trackers and LeetCode heatmaps) and implement a dedicated **Rewards Store** to drive user retention via loyalty points.

## 👥 1. Profile Screen (`Profile.jsx`) Architecture

The Profile page will be a scrollable, mobile-first dashboard divided into four core zones.

### A. User Identity & Gamified Level
- Circular glow-bordered avatar.
- **Level Progress:** A segmented XP bar showing progress to the next level.
- **Loyalty Points (Coins):** A highly visible badge with a glowing icon.

### B. Activity Heatmap (The "LeetCode Grid")
- A visual 7x5 grid representing the last 30-35 days of activity.
- Empty states will use a dim slate color (`#292524`).
- Active states will map to shades of Red based on intensity (e.g., light red for 1 run, intense `#EB0003` for 3+ captures).
- Interactive tooltip/popover explaining the activity for bounded days.

### C. Lifetime Stats Grid
- A 2-column or bento-box layout displaying:
  - Total Distance
  - Territories Owned
  - Global Rank
  - Win Rate
- Clean tracking typography for the numbers to feel "tactical".

### D. Squad Status Hook
- **If Unassigned:** A bold CTA prompting the user to "Join / Create Squad" which routes to `/modes`.
- **If Assigned:** A compact squad card showing the squad's name, rank, and a row of overlapping member avatars.

---

## 🛍️ 2. Redeem Rewards Store (`RedeemMe.jsx`)

The store acts as the primary intrinsic motivator.

### Screen Layout
- Top sticky header displaying current **Loyalty Balance**.
- **Reward Cards (Scrollable List):**
  - Premium dark-glassmorphism background.
  - Image/Icon of the reward (e.g., Hoodie, Subscription).
  - Title and Description.
  - "Cost" badge highlighting the required coins.
  - Disabled states for rewards the user cannot yet afford.

### Manual Redemption Section
- Fixed at the bottom: An input field + CTA allowing users to paste promo codes manually.

---

## 🔄 3. Routing & Navigation Strategy

1. Ensure `<Route path="/profile" element={<Profile />} />` exists in `App.jsx`.
2. Add `<Route path="/redeem" element={<RedeemMe />} />` in `App.jsx`.
3. Link the two: 
   - `Profile.jsx` → "Redeem Rewards" button triggers `navigate('/redeem')`.
   - `Profile.jsx` → "Join Squad" button triggers `navigate('/modes')`.

---

## 🎨 4. Tailwind Styling Rules
- **Themes:** Heavy reliance on black/dark gray (`#0a0a0a`, `#141414`) to make the primary red accent (`#EB0003`) pop.
- **Animations:** 
  - `animate-pulse` gently applied to the coin balance.
  - Staggered reveals for profile sections to feel performant.
  - Hover states on heatmap blocks to slightly scale up.
