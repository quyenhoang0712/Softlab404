/**
 * Lightweight dense linear algebra utilities for small-dimension (d = 8)
 * on-device Contextual Bandit (Disjoint LinUCB) ridge regression.
 */

export function createIdentityMatrix(d: number, scale = 1): number[][] {
  const m: number[][] = []
  for (let i = 0; i < d; i++) {
    const row = new Array<number>(d).fill(0)
    row[i] = scale
    m.push(row)
  }
  return m
}

export function createZeroVector(d: number): number[] {
  return new Array<number>(d).fill(0)
}

export function dot(a: readonly number[], b: readonly number[]): number {
  let sum = 0
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) sum += a[i] * b[i]
  return sum
}

export function matVecMul(M: readonly (readonly number[])[], v: readonly number[]): number[] {
  const out = new Array<number>(M.length).fill(0)
  for (let i = 0; i < M.length; i++) {
    let sum = 0
    const row = M[i]
    for (let j = 0; j < row.length; j++) {
      sum += row[j] * v[j]
    }
    out[i] = sum
  }
  return out
}

export function addOuterProductInPlace(A: number[][], x: readonly number[]): void {
  const d = A.length
  for (let i = 0; i < d; i++) {
    const xi = x[i]
    const row = A[i]
    for (let j = 0; j < d; j++) {
      row[j] += xi * x[j]
    }
  }
}

export function addScaledVectorInPlace(b: number[], x: readonly number[], scale: number): void {
  for (let i = 0; i < b.length; i++) {
    b[i] += scale * x[i]
  }
}

export function l2Norm(v: readonly number[]): number {
  let sum = 0
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i]
  return Math.sqrt(sum)
}

/**
 * Exact Gauss-Jordan inversion with partial pivoting.
 * Ridge-regularized matrices (A = lambda*I + sum x x^T) are strictly positive definite.
 */
export function invertMatrix(matrix: readonly (readonly number[])[]): number[][] {
  const n = matrix.length
  const aug: number[][] = matrix.map((row, i) => {
    const ext = new Array<number>(2 * n).fill(0)
    for (let j = 0; j < n; j++) ext[j] = row[j]
    ext[n + i] = 1
    return ext
  })

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxAbs = Math.abs(aug[col][col])
    for (let r = col + 1; r < n; r++) {
      const candidate = Math.abs(aug[r][col])
      if (candidate > maxAbs) {
        maxAbs = candidate
        pivotRow = r
      }
    }

    if (maxAbs < 1e-10) {
      return createIdentityMatrix(n, 1)
    }

    if (pivotRow !== col) {
      const tmp = aug[col]
      aug[col] = aug[pivotRow]
      aug[pivotRow] = tmp
    }

    const pivot = aug[col][col]
    const invPivot = 1 / pivot
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] *= invPivot
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = aug[r][col]
      if (factor === 0) continue
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j]
      }
    }
  }

  return aug.map(row => row.slice(n))
}
