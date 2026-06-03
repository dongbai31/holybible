require("dotenv/config");

const path = require("path");
const { CleanWebpackPlugin } = require("clean-webpack-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const workbox = require("workbox-webpack-plugin");
const webpack = require("webpack");

const isProduction = process.env.NODE_ENV === "production";
const version = require("./package.json").version;

const config = {
  entry: {
    polyfills: "./src/polyfills.ts",
    main: ["normalize.css", "./src/styles.sass", "./src/main.tsx"],
  },
  output: {
    path: path.resolve("dist", "web"),
    publicPath: isProduction ? "./" : "/",
    filename: "[name].[contenthash:12].js",
  },
  mode: isProduction ? "production" : "development",
  resolve: {
    extensions: [".js", ".jsx", ".ts", ".tsx"],
  },
  module: {
    rules: [
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, "css-loader"],
      },
      {
        test: /\.(gif|jpe?g|png)$/,
        loader: "url-loader",
        options: {
          limit: 10000,
          name: "[name].[contenthash:12].[ext]",
        },
      },
      {
        test: /\.sass$/,
        use: [
          MiniCssExtractPlugin.loader,
          "css-loader",
          {
            loader: "sass-loader",
            options: {
              api: "modern-compiler",
            },
          },
        ],
      },
      {
        test: /\.svg$/,
        loader: "raw-loader",
      },
      {
        test: /\.(ts|tsx)$/,
        include: path.resolve("./src"),
        loader: "ts-loader",
      },
    ],
  },
  plugins: [
    new CleanWebpackPlugin(),
    new CopyWebpackPlugin({
      patterns: [
        { from: "public/shared" },
        {
          from: "public/web",
          filter: (path) => !path.includes("index.html"),
        },
      ],
    }),
    new HtmlWebpackPlugin({
      template: "./target/web/index.html",
    }),
    new MiniCssExtractPlugin({
      filename: "[name].[contenthash:12].css",
    }),
    new webpack.DefinePlugin({
      BUILD_TARGET: JSON.stringify("web"),
      DEV: JSON.stringify(!isProduction),
      VERSION: JSON.stringify(version),
      BIBLE_DATA_BASE: JSON.stringify(
        isProduction
          ? process.env.BIBLE_DATA_BASE || ''
          : '/data',
      ),
    }),
  ],
  devtool: "source-map",
  stats: {
    warnings: false,
  },
};

if (isProduction) {
  config.plugins.push(
    new webpack.LoaderOptionsPlugin({
      minimize: true,
      debug: false,
    }),
  );
}

if (isProduction) {
  config.plugins.push(
    new workbox.GenerateSW({
      cacheId: "holybible-cache",
      dontCacheBustURLsMatching: /\.\w{12}\./,
    }),
  );
}

if (!isProduction) {
  config.devServer = {
    historyApiFallback: true,
    port: 3000,
    hot: true,
    client: {
      overlay: {
        errors: true,
        warnings: false,
      },
    },
  };
}

module.exports = config;
