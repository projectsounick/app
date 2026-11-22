export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: "streak" | "steps" | "water" | "workout" | "nutrition";
  unlocked: boolean;
  currentValue: number;
  targetValue: number;
  unit: string;
  color: string;
}

export const badgesService = {
  calculateBadges(userStats: {
    steps?: number;
    water?: number;
    streak?: number;
    completedWorkouts?: number;
  }): BadgeItem[] {
    const steps = userStats.steps || 0;
    const water = userStats.water || 0;
    const streak = userStats.streak || 0;
    const completedWorkouts = userStats.completedWorkouts || 0;

    return [
      {
        id: "first_5k",
        title: "First 5K",
        description: "Walk 5,000 steps in a single day",
        icon: "footsteps",
        category: "steps",
        unlocked: steps >= 5000,
        currentValue: Math.min(steps, 5000),
        targetValue: 5000,
        unit: "steps",
        color: "#4FC3F7",
      },
      {
        id: "10k_champion",
        title: "10K Champion",
        description: "Hit the gold standard 10,000 daily steps",
        icon: "trophy",
        category: "steps",
        unlocked: steps >= 10000,
        currentValue: Math.min(steps, 10000),
        targetValue: 10000,
        unit: "steps",
        color: "#FFD54F",
      },
      {
        id: "hydration_hero",
        title: "Hydration Master",
        description: "Log at least 10 glasses of water in a day",
        icon: "water",
        category: "water",
        unlocked: water >= 10,
        currentValue: Math.min(water, 10),
        targetValue: 10,
        unit: "glasses",
        color: "#00E5FF",
      },
      {
        id: "streak_3",
        title: "Streak Starter",
        description: "Maintain a 3-day active fitness streak",
        icon: "flame",
        category: "streak",
        unlocked: streak >= 3,
        currentValue: Math.min(streak, 3),
        targetValue: 3,
        unit: "days",
        color: "#FF7043",
      },
      {
        id: "streak_7",
        title: "7-Day Warrior",
        description: "Unstoppable consistency for 7 days straight",
        icon: "flash",
        category: "streak",
        unlocked: streak >= 7,
        currentValue: Math.min(streak, 7),
        targetValue: 7,
        unit: "days",
        color: "#FFB300",
      },
      {
        id: "streak_30",
        title: "30-Day Legend",
        description: "Complete an entire month without missing a beat",
        icon: "shield-checkmark",
        category: "streak",
        unlocked: streak >= 30,
        currentValue: Math.min(streak, 30),
        targetValue: 30,
        unit: "days",
        color: "#E040FB",
      },
      {
        id: "century_club",
        title: "Century Club",
        description: "Complete 100 total workout sessions",
        icon: "barbell",
        category: "workout",
        unlocked: completedWorkouts >= 100,
        currentValue: Math.min(completedWorkouts, 100),
        targetValue: 100,
        unit: "sessions",
        color: "#00E676",
      },
    ];
  },
};

