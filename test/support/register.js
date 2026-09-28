// Lets tests import modules that import 'obsidian', by pointing it at the
// stand-in below. Used as: node --import ./test/support/register.js
import { register } from 'node:module';

register('./hooks.js', import.meta.url);
