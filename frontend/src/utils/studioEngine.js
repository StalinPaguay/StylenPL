export const STUDIO_MODELS = Object.freeze([
  'male',
  'female',
]);

export const STUDIO_ANGLES = Object.freeze([
  0,
  90,
  180,
]);

export const STUDIO_WIDTH = 360;
export const STUDIO_HEIGHT = 640;
export const MAX_STUDIO_LAYERS = 12;

export const STUDIO_CATEGORIES = Object.freeze([
  'camiseta',
  'pantalon',
  'vestido',
  'chaqueta',
  'calzado',
  'accesorio',
  'otro',
]);

const DEFAULT_POSITIONS = {
  camiseta: { x: 180, y: 220, width: 210, height: 190 },
  pantalon: { x: 180, y: 445, width: 145, height: 280 },
  vestido: { x: 180, y: 300, width: 205, height: 350 },
  chaqueta: { x: 180, y: 225, width: 230, height: 210 },
  calzado: { x: 180, y: 590, width: 120, height: 55 },
  accesorio: { x: 180, y: 150, width: 100, height: 100 },
  otro: { x: 180, y: 280, width: 150, height: 150 },
};

function clamp(value, min, max, fallback) {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}

function validId(value) {
  return typeof value === 'string' &&
    /^[a-f0-9]{24}$/i.test(value);
}

export function createStudioState() {
  return {
    model: 'male',
    angle: 0,
    layers: [],
    selectedId: null,
  };
}

export function normalizeStudioGarment(item, source) {
  if (
    !item ||
    !validId(item.id) ||
    !['wardrobe', 'marketplace'].includes(source)
  ) {
    return null;
  }

  if (
    source === 'marketplace' &&
    item.status !== 'disponible'
  ) {
    return null;
  }

  const category = source === 'wardrobe'
    ? item.category
    : item.clothing_category;

  const name = source === 'wardrobe'
    ? item.name
    : item.title;

  const color = source === 'wardrobe'
    ? item.color
    : item.clothing_color;

  const size = source === 'wardrobe'
    ? item.size
    : item.clothing_size;

  if (
    typeof name !== 'string' ||
    !name.trim()
  ) {
    return null;
  }

  const image = typeof item.image_data === 'string' &&
    item.image_data.length <= 1400000 &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
      .test(item.image_data)
    ? item.image_data
    : null;

  const id = item.id.toLowerCase();

  return {
    id,
    key: `${source}:${id}`,
    source,
    name: name.trim().slice(0, 150),
    category: STUDIO_CATEGORIES.includes(category)
      ? category
      : 'otro',
    color: typeof color === 'string'
      ? color.slice(0, 50)
      : '',
    size: typeof size === 'string'
      ? size.slice(0, 20)
      : '',
    image,
    ownerId: validId(item.owner_id)
      ? item.owner_id.toLowerCase()
      : null,
    publicationId: source === 'marketplace'
      ? id
      : null,
    mode: ['venta', 'intercambio', 'ambos']
      .includes(item.mode)
      ? item.mode
      : null,
    priceCents: Number.isSafeInteger(item.price_cents) &&
      item.price_cents > 0 &&
      item.price_cents <= 1000000
      ? item.price_cents
      : null,
  };
}

export function createStudioLayer(garment) {
  if (
    !garment ||
    !validId(garment.id) ||
    !['wardrobe', 'marketplace'].includes(garment.source) ||
    garment.key !== `${garment.source}:${garment.id}` ||
    !STUDIO_CATEGORIES.includes(garment.category)
  ) {
    return null;
  }

  const position = DEFAULT_POSITIONS[garment.category];

  return {
    id: garment.key,
    garment: { ...garment },
    x: position.x,
    y: position.y,
    width: position.width,
    height: position.height,
    scale: 1,
    rotation: 0,
  };
}

export function projectStudioLayer(layer, angle) {
  if (!layer || !STUDIO_ANGLES.includes(angle)) {
    return null;
  }

  const lateral = angle === 90;
  const posterior = angle === 180;

  return {
    ...layer,
    x: lateral
      ? 180 + (layer.x - 180) * 0.45
      : posterior
        ? STUDIO_WIDTH - layer.x
        : layer.x,
    y: layer.y,
    width: layer.width * (lateral ? 0.48 : 1),
    height: layer.height,
    rotation: posterior
      ? -layer.rotation
      : layer.rotation,
    perspective: angle,
    approximate: angle !== 0 || !layer.garment.image,
    image: angle === 0
      ? layer.garment.image
      : null,
  };
}

export function getStudioPerspective(state, angle) {
  if (!STUDIO_ANGLES.includes(angle)) {
    return [];
  }

  return state.layers.map(
    (layer) => projectStudioLayer(layer, angle)
  );
}

export function getStudioViews(state) {
  return STUDIO_ANGLES.map((angle) => ({
    angle,
    model: state.model,
    layers: getStudioPerspective(state, angle),
  }));
}

function updateLayer(layer, changes = {}) {
  return {
    ...layer,
    x: clamp(changes.x, 0, STUDIO_WIDTH, layer.x),
    y: clamp(changes.y, 0, STUDIO_HEIGHT, layer.y),
    scale: clamp(changes.scale, 0.25, 3, layer.scale),
    rotation: clamp(
      changes.rotation,
      -180,
      180,
      layer.rotation
    ),
  };
}

export function studioReducer(state, action) {
  switch (action.type) {
    case 'SET_MODEL':
      return STUDIO_MODELS.includes(action.model)
        ? { ...state, model: action.model }
        : state;

    case 'SET_ANGLE':
      return STUDIO_ANGLES.includes(action.angle)
        ? { ...state, angle: action.angle }
        : state;

    case 'ADD_GARMENT': {
      const layer = createStudioLayer(action.garment);

      if (!layer) {
        return state;
      }

      if (state.layers.some(
        (item) => item.id === layer.id
      )) {
        return {
          ...state,
          selectedId: layer.id,
        };
      }

      if (state.layers.length >= MAX_STUDIO_LAYERS) {
        return state;
      }

      return {
        ...state,
        layers: [...state.layers, layer],
        selectedId: layer.id,
      };
    }

    case 'SELECT_LAYER':
      return state.layers.some(
        (layer) => layer.id === action.id
      )
        ? { ...state, selectedId: action.id }
        : state;

    case 'UPDATE_LAYER':
      return {
        ...state,
        layers: state.layers.map((layer) =>
          layer.id === action.id
            ? updateLayer(layer, action.changes)
            : layer
        ),
      };

    case 'REMOVE_LAYER':
      return {
        ...state,
        layers: state.layers.filter(
          (layer) => layer.id !== action.id
        ),
        selectedId: state.selectedId === action.id
          ? null
          : state.selectedId,
      };

    case 'MOVE_LAYER': {
      const index = state.layers.findIndex(
        (layer) => layer.id === action.id
      );

      if (![-1, 1].includes(action.direction)) {
        return state;
      }

      const destination = index + action.direction;

      if (
        index < 0 ||
        destination < 0 ||
        destination >= state.layers.length
      ) {
        return state;
      }

      const layers = [...state.layers];

      [layers[index], layers[destination]] = [
        layers[destination],
        layers[index],
      ];

      return { ...state, layers };
    }

    case 'RESET_LAYER':
      return {
        ...state,
        layers: state.layers.map((layer) =>
          layer.id === action.id
            ? createStudioLayer(layer.garment)
            : layer
        ),
      };

    case 'CLEAR_OUTFIT':
      return {
        ...state,
        layers: [],
        selectedId: null,
      };

    case 'RESET_STUDIO':
      return createStudioState();

    default:
      return state;
  }
}
