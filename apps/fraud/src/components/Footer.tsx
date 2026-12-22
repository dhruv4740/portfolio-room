import { motion } from 'framer-motion';
import { FaTwitter, FaLinkedin, FaGithub } from 'react-icons/fa';
import { notInDemo } from '../lib/note';

export default function Footer() {
  return (
    <footer className="bg-gray-900 py-12">
      <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Branding */}
        <div>
          <h3 className="text-cyber-primary text-2xl font-bold mb-4">CyberSafe</h3>
          <p className="text-gray-400">
            Protecting your financial transactions with cutting-edge fraud detection.
          </p>
        </div>

        {/* Quick Links */}
        <div>
          <h4 className="text-gray-200 font-semibold mb-4">Quick Links</h4>
          <ul className="space-y-2">
            <li>
              <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="text-gray-400 hover:text-cyber-primary transition-colors">
                Home
              </button>
            </li>
            <li>
              <button type="button" onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} className="text-gray-400 hover:text-cyber-primary transition-colors">
                Features
              </button>
            </li>
            <li>
              <button type="button" onClick={() => notInDemo()} className="text-gray-400 hover:text-cyber-primary transition-colors">
                Pricing
              </button>
            </li>
            <li>
              <button type="button" onClick={() => notInDemo()} className="text-gray-400 hover:text-cyber-primary transition-colors">
                Contact
              </button>
            </li>
          </ul>
        </div>

        {/* Social Media */}
        <div>
          <h4 className="text-gray-200 font-semibold mb-4">Follow Us</h4>
          <div className="flex space-x-4">
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              aria-label="twitter"
              onClick={() => notInDemo()}
              className="text-gray-400 hover:text-cyber-primary transition-colors"
            >
              <FaTwitter size={24} />
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              aria-label="linkedin"
              onClick={() => notInDemo()}
              className="text-gray-400 hover:text-cyber-primary transition-colors"
            >
              <FaLinkedin size={24} />
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              aria-label="github"
              onClick={() => notInDemo()}
              className="text-gray-400 hover:text-cyber-primary transition-colors"
            >
              <FaGithub size={24} />
            </motion.button>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="mt-12 border-t border-gray-800 pt-6 text-center text-gray-500 text-sm">
        © {new Date().getFullYear()} CyberSafe. All rights reserved.
      </div>
    </footer>
  );
}
