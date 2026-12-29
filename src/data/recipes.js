/**
 * Built-in recipes matching Figure 3.6 ERD:
 * { id, title, ingredients: string[], steps: string[], timeMinutes, tags }
 * Strictly food-only — medicines are never included in recipes.
 */
export const BUILT_IN_RECIPES = [
  {
    id: 'bread-pizza-toast',
    title: 'Bread Pizza Toast',
    timeMinutes: 10,
    ingredients: ['bread', 'tomato sauce', 'cheese', 'tomato', 'onion', 'capsicum'],
    steps: [
      'Spread tomato sauce evenly over slices of bread.',
      'Top with chopped onion, tomato, or capsicum if on hand.',
      'Add grated cheese and a pinch of oregano or chilli flakes.',
      'Toast in a covered pan on low heat for 4–5 minutes until crisp and melted.',
    ],
  },
  {
    id: 'bread-pudding',
    title: 'Bread Pudding',
    timeMinutes: 25,
    ingredients: ['bread', 'milk', 'sugar', 'butter', 'eggs', 'banana'],
    steps: [
      'Tear or cube bread slices into a greased bowl or baking dish.',
      'Whisk warm milk with sugar (and an egg or mashed ripe banana if available).',
      'Pour over the bread and let it soak for 5–10 minutes.',
      'Cook covered on low heat or bake at 180°C for 15–20 minutes until set.',
    ],
  },
  {
    id: 'french-toast',
    title: 'Quick Masala French Toast',
    timeMinutes: 10,
    ingredients: ['bread', 'milk', 'eggs', 'butter', 'onion', 'tomato'],
    steps: [
      'Beat eggs with a splash of milk, salt, pepper, and optional chopped onion/tomato.',
      'Dip each bread slice quickly into the mixture on both sides.',
      'Cook on a lightly buttered tawa until golden brown on both sides.',
      'Serve hot with ketchup or chutney.',
    ],
  },
  {
    id: 'dahi-toast',
    title: 'Spiced Curd Toast (Dahi Tadka Toast)',
    timeMinutes: 10,
    ingredients: ['bread', 'curd', 'yogurt', 'onion', 'tomato', 'coriander'],
    steps: [
      'Mix thick curd with a pinch of salt, turmeric, chilli powder, and chopped veggies.',
      'Spread the spiced curd mixture over bread slices.',
      'Toast curd-side up on a greased pan first, then flip gently for 2 minutes.',
      'Finish with a quick mustard-seed tadka if desired.',
    ],
  },
  {
    id: 'paneer-bhurji',
    title: 'Paneer Bhurji',
    timeMinutes: 15,
    ingredients: ['paneer', 'tomato', 'onion', 'tomato sauce', 'coriander', 'butter'],
    steps: [
      'Crumble paneer into a bowl.',
      'Sauté chopped onion in oil or butter until translucent, then add tomato and spices.',
      'Stir in crumbled paneer (and a spoon of tomato sauce if making it tangy).',
      'Cook for 3–4 minutes, garnish with coriander, and serve with bread or roti.',
    ],
  },
  {
    id: 'paneer-paratha-filling',
    title: 'Paneer Sandwich / Wrap',
    timeMinutes: 12,
    ingredients: ['paneer', 'bread', 'tomato sauce', 'curd', 'cheese', 'capsicum'],
    steps: [
      'Mix crumbled paneer with a spoon of curd or tomato sauce, salt, and pepper.',
      'Layer the filling between bread slices (add sliced capsicum or cheese if available).',
      'Toast on a tawa with a little butter until golden and crisp.',
    ],
  },
  {
    id: 'banana-milkshake',
    title: 'Banana Milkshake / Smoothie',
    timeMinutes: 5,
    ingredients: ['milk', 'banana', 'curd', 'yogurt', 'oats', 'sugar'],
    steps: [
      'Slice ripe bananas into a blender jar.',
      'Add chilled milk (or a mix of milk and curd for a thicker smoothie).',
      'Optionally add a spoon of oats or a drizzle of honey/sugar.',
      'Blend until smooth and serve immediately.',
    ],
  },
  {
    id: 'dahi-kadhi',
    title: 'Quick Curd Tadka (Raita / Kadhi)',
    timeMinutes: 10,
    ingredients: ['curd', 'yogurt', 'tomato', 'onion', 'cucumber', 'coriander'],
    steps: [
      'Whisk curd with a little water until smooth and season with salt and roasted cumin.',
      'Fold in finely chopped cucumber, onion, or tomato.',
      'Temper with cumin or mustard seeds if serving warm alongside rice.',
    ],
  },
  {
    id: 'tomato-pasta',
    title: 'Quick Tomato Sauce Pasta',
    timeMinutes: 18,
    ingredients: ['pasta', 'tomato sauce', 'tomato', 'cheese', 'onion', 'butter'],
    steps: [
      'Boil pasta in salted water until tender, reserving a splash of pasta water.',
      'Sauté garlic/onion in butter, then stir in tomato sauce and chopped tomatoes.',
      'Toss cooked pasta in the sauce with a splash of pasta water.',
      'Top with grated cheese and serve warm.',
    ],
  },
  {
    id: 'egg-bhurji',
    title: 'Indian Egg Bhurji',
    timeMinutes: 10,
    ingredients: ['eggs', 'tomato', 'onion', 'bread', 'butter', 'milk'],
    steps: [
      'Sauté chopped onion and tomato in oil or butter with turmeric and chilli powder.',
      'Whisk eggs with a tiny splash of milk for softer curds and pour into the pan.',
      'Scramble gently until just cooked through.',
      'Serve warm with toasted bread.',
    ],
  },
  {
    id: 'overnight-oats',
    title: 'Milk & Oats Bowl',
    timeMinutes: 8,
    ingredients: ['oats', 'milk', 'banana', 'curd', 'yogurt', 'apple'],
    steps: [
      'Simmer oats in milk for 4–5 minutes (or soak overnight with curd/milk in the fridge).',
      'Top with sliced banana or apple and a pinch of cinnamon.',
      'Sweeten lightly and enjoy warm or chilled.',
    ],
  },
  {
    id: 'fried-rice',
    title: 'Quick Tawa Pulao / Fried Rice',
    timeMinutes: 15,
    ingredients: ['rice', 'leftovers', 'tomato', 'onion', 'tomato sauce', 'eggs', 'paneer'],
    steps: [
      'Heat oil or butter in a wide pan and sauté chopped onion, tomato, or veggies.',
      'Add crumbled paneer or scrambled egg for extra protein if available.',
      'Stir in cooked/leftover rice and a spoon of tomato sauce or soy sauce.',
      'Toss over high heat for 3–4 minutes until hot and aromatic.',
    ],
  },
  {
    id: 'spinach-paneer',
    title: 'Quick Palak Paneer Scramble',
    timeMinutes: 15,
    ingredients: ['spinach', 'paneer', 'tomato', 'onion', 'curd', 'butter'],
    steps: [
      'Wash and finely chop spinach leaves.',
      'Sauté onion and tomato in butter with cumin and turmeric.',
      'Add spinach and wilt for 2–3 minutes, then fold in paneer and a spoon of curd.',
      'Simmer briefly and serve hot.',
    ],
  },
  {
    id: 'bread-upma',
    title: 'Quick Bread Upma',
    timeMinutes: 12,
    ingredients: ['bread', 'onion', 'tomato', 'tomato sauce', 'curd', 'coriander'],
    steps: [
      'Cube leftover bread slices into bite-sized pieces.',
      'Sauté mustard seeds, onion, and tomato in a pan until soft.',
      'Add bread cubes, salt, turmeric, and a splash of tomato sauce or curd to moisten.',
      'Toss gently for 2–3 minutes and garnish with coriander.',
    ],
  },
];
