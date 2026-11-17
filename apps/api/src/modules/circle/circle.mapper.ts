/** 圈子响应映射：纯数据转换，不访问数据库 */

export interface CirclePostRow {
  id: string;
  content: string;
  mediaJson: unknown;
  pinned: boolean;
  featured: boolean;
  likeCount: number;
  commentCount: number;
  favoriteCount: number;
  viewCount: number;
  publishedAt: Date | null;
  createdAt: Date;
  user: { id: string; nickname: string | null; avatarKey: string | null };
  category: { id: string; name: string };
  topics: { topic: { id: string; name: string } }[];
  products?: {
    product: {
      id: string;
      title: string;
      mainImageKey: string | null;
      priceMinCents: number;
      status: string;
    };
  }[];
}

export interface CircleCommentRow {
  id: string;
  parentId: string | null;
  content: string;
  createdAt: Date;
  userId: string;
  user: { id: string; nickname: string | null; avatarKey: string | null };
}

export function circleMediaKeys(mediaJson: unknown): string[] {
  if (!Array.isArray(mediaJson)) return [];
  return mediaJson
    .map((item) => (item as { key?: string } | null)?.key)
    .filter((key): key is string => Boolean(key));
}

export function toCirclePostView(
  post: CirclePostRow,
  liked: boolean,
  favorited: boolean,
  followingAuthor = false,
) {
  return {
    id: post.id,
    content: post.content,
    images: circleMediaKeys(post.mediaJson),
    pinned: post.pinned,
    featured: post.featured,
    likeCount: post.likeCount,
    commentCount: post.commentCount,
    favoriteCount: post.favoriteCount,
    viewCount: post.viewCount,
    createdAt: post.createdAt,
    publishedAt: post.publishedAt,
    author: post.user,
    category: post.category,
    topics: post.topics.map((item) => item.topic),
    products: (post.products ?? [])
      .map((item) => item.product)
      .filter((product) => product.status === 'ON_SALE'),
    liked,
    favorited,
    followingAuthor,
  };
}

export function toCircleCommentView(row: CircleCommentRow) {
  return {
    id: row.id,
    parentId: row.parentId,
    content: row.content,
    createdAt: row.createdAt,
    author: row.user,
  };
}
